---
title: Codex 国内订阅指南
date: 2026-12-20 21:50:00
categories:
  - 随笔
tags:
  - Codex
  - ChatGPT
  - 订阅
  - Google Play
  - 身份验证器
---

这套方法的流程是：先给外区 Google 账号绑定银行卡，再通过安卓端 Google Play 订阅 ChatGPT，最后开启身份验证器，用动态验证码登录 Codex。

<!-- more -->

## 准备工作

开始前，先确认以下条件：

- 一台可以正常使用 Google Play 的安卓手机。
- 一个外区 Google 账号，且该账号未登录过 Codex。
- 一张可用的 Visa 或 Mastercard，卡内余额充足，并已开通境外线上支付。
- 稳定的网络节点。下文以日本节点为例，有条件的也可以尝试菲律宾节点。

> 支付币种、订阅价格和续费金额以实际页面为准。不同账号、付款资料和发卡行的显示结果可能不一样。

## 一、添加支付方式

在浏览器中打开 [Google 付款中心](https://payments.google.com/gp/w/home/paymentmethods)。

登录外区 Google 账号，进入「支付方式」，点击「添加支付方式」，绑定你的 Visa 或 Mastercard。

<figure class="post-figure"><img src="/tupian/posts/Codex%E5%9B%BD%E5%86%85%E8%AE%A2%E9%98%85%E6%8C%87%E5%8D%97/google-payment.webp" alt="在 Google 付款中心添加支付方式" style="width:90%;" loading="lazy" decoding="async"><figcaption>Google 付款中心 · 支付方式页面</figcaption></figure>

绑卡前注意两点：

1. 确保卡内余额能够覆盖订阅费用，最好留出少量余量。
2. 有些卡可以直接按人民币扣款，有些卡需要提前购汇或转入外币。具体扣款方式、汇率和手续费以发卡行规则为准。

## 二、通过安卓端完成订阅

整个操作过程保持连接同一个节点，不要在付款中途切换节点或账号。这里使用日本节点，支付时按日元结算。

1. 在安卓手机上打开 Google Play，登录刚才绑卡的外区 Google 账号。
2. 下载并安装 ChatGPT App。
3. 打开 ChatGPT，使用该 Google 账号登录。
4. 进入 App 内的订阅页面，选择需要的套餐。
5. 付款前核对币种、金额、续费周期和扣款银行卡，确认无误后再支付。

有条件的也可以尝试菲律宾节点，操作时的订阅费用比日元支付低约 3 元。这个差价仅供参考，平台价格可能调整，最终以付款页面显示的金额为准。

## 三、开启身份验证器

订阅成功后，先不要急着登录 Codex。建议先在 ChatGPT 网页版开启身份验证器，后续登录会方便一些。

1. 在浏览器中打开 [ChatGPT](https://chatgpt.com/)，登录刚完成订阅的账号。
2. 点击左下角头像，依次进入「设置」→「账户安全与登录」。
3. 找到「多因素身份验证（MFA）」，开启「身份验证器应用」。
4. 在手机上安装身份验证器 App，例如 Microsoft Authenticator 或 Google Authenticator。
5. 按页面提示扫描二维码，或手动输入设置密钥，再填写 App 生成的 6 位动态验证码，完成绑定。
6. 如果页面提供恢复码或备用验证方式，按提示妥善保存。

<figure class="post-figure"><img src="/tupian/posts/Codex%E5%9B%BD%E5%86%85%E8%AE%A2%E9%98%85%E6%8C%87%E5%8D%97/chatgpt-mfa.webp" alt="在 ChatGPT 设置中开启身份验证器" style="width:90%;" loading="lazy" decoding="async"><figcaption>ChatGPT 设置 → 账户安全与登录 → 开启身份验证器应用</figcaption></figure>

## 四、登录 Codex

完成上述设置后，再登录 Codex。页面要求二次验证时，选择身份验证器，打开手机上的验证器 App，输入当前显示的 6 位动态验证码即可。

这样就可以通过动态验证码完成验证，不需要再绑定国外手机号接收短信。动态验证码会定时刷新，输入时使用 App 中最新的一组。

## 操作时的几个细节

- Google Play、Google 付款中心和 ChatGPT 尽量使用同一个外区 Google 账号，避免订阅到其他账号上。
- 付款前确认币种和金额；如果页面显示不符合预期，先不要支付，检查账号地区、付款资料和节点设置。
- 身份验证器的二维码、设置密钥、恢复码和动态验证码不要发给他人。
- 更换手机前先迁移身份验证器，避免旧手机停用后无法通过验证。
- 订阅完成后，可以在 Google Play 的「付款和订阅」中查看订阅状态及下次扣款时间。
