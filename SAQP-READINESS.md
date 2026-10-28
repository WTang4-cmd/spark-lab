# SAQP 就绪度评估

来源:用户提供的 SAQP 说明(Thao Le Dinh Dong 于 2026-10-28 更新的 OIDC 流程页参考文献)。

---

## 一、三个时间尺度,别混在一起

| 尺度 | 内容 | 依赖 |
|---|---|---|
| **1 天** | 写 OIDC 客户端代码(login / callback / logout / 会话) | 无 —— 文档已给全部端点 |
| **1 周** | 加上注册应用、拿 client secret、跑通真实登录 | 等 IT 注册 |
| **数周** | **SAQP**:加固、文档、扫描、抓包、手工测试 | 等系统 + 文档 + SSME 指导 |

**"内部不是 vendor" 不影响第一项和第二项** —— 代码怎么写跟审批路径无关。**它影响的是第三项里谁负责。**

---

## 二、SAQP 到底要什么

按你给的定义,它不是一张表,是一次**完整安全评估**,由 **product team 和 SAQP team 一起做**。

**七项硬要求:**

1. **加固好的系统** —— *"hardened and scanned, then the application is installed and made ready with test users and scanned using the SAQP testing tools"*
2. **完整文档** —— 架构、配置、安全方面,按 SAQP Best Practices 提供
3. **测试用户就绪** —— 应用装好后要能登录、能操作
4. **漏洞扫描** —— 商业扫描工具,查已知弱点
5. **网络抓包分析** —— *"analysis of client/server network packet captures"*
6. **手工测试** —— SAQP 团队自己探
7. **架构评审 + 访谈** —— 一次或多次讨论

**注意第 5 项:** 他们要看**实际流量的抓包**。所以我们和 ACE、和 Entra ID 的每一次出站调用,**都会被看到。** 这也是为什么 I8(egress assessment)在架构里是硬门槛 —— 两边在问同一个问题。

---

## 三、现状盘点

### 已经具备的

| 项 | 状态 | 对 SAQP 的意义 |
|---|---|---|
| **零第三方依赖** | ✅ `crypto fs http path`,全 Node 内置 | **没有 CVE 可扫** —— SAQP 里最省事的一项 |
| **无数据库** | ✅ 文件存储,原子写入 | 没有数据库攻击面 |
| **代码量小** | ✅ server 337 行,store 300 行 | 评审成本低 |
| **审计日志** | ✅ `audit.json`,每次变更有记录 | 满足可追溯性 |
| **枚举校验** | ✅ stage / status 非法值无法写入 | 输入校验的一部分 |
| **请求体上限** | ✅ 超限返回 413,不静默丢弃 | 拒绝服务防护的基础 |
| **架构文档** | ✅ `SPARK-LAB-ARCHITECTURE.md`(819 行) | 有评审基础,但没按 SAQP 格式 |

### 缺的

| 项 | 状态 | 严重度 |
|---|---|---|
| **认证** | ❌ 只有一层可伪造的请求头 | **致命** —— 已在做 OIDC |
| **安全响应头** | ❌ 只有 `nosniff`,没有 CSP / HSTS / X-Frame-Options / Referrer-Policy | 扫描必报 |
| **限流** | ❌ 无 | 扫描可能报 |
| **CSRF 防护** | ❌ 无(还没有会话,所以还没有这个问题) | OIDC 之后必须有 |
| **会话安全** | ❌ 未实现 | OIDC 之后必须有 |
| **安全文档** | ❌ 不存在 | **SAQP 收资料时就要** |
| **加固** | ❌ 未在 SLB 管理的主机上 | **必须迁到 SLB 管理的服务器** |
| **测试用户** | ❌ 无账号体系 | 装好后要有 |
| **流量图 / 抓包** | ❌ 无 | SAQP 明确要求 |

---

## 四、最省时间的一步:先找 Tech Center 的 SSME

**你给的文档最后一句:**

> *"Engage with your **Tech Center SSMEs** for guidance."*

**这是整段话里最有用的一句,也是最容易被跳过的一句。**

**为什么先找他:** SAQP 的通过标准是**实际执行的人**掌握的。你按自己的理解加固、写文档、准备材料,**很可能做到 80% 才发现打分的是另外 20%。**

**找他之前准备好三个问题:**

1. **"我们是业务团队自建的应用,不是 vendor 交付的。SAQP 里谁是 product team?"**
   —— 决定是你们自己准备,还是 IT 的平台团队准备系统

2. **"最小可行的一套材料是什么?"**
   —— 全量 SAQP 材料可能几十页。**先问哪几份是必须的**

3. **"有没有已经通过 SAQP 的类似内部小工具,能给我看它的材料清单?"**
   —— **照着一个通过的案例做,比自己理解快十倍**

**这一小时的对话,可能省掉两周返工。**

---

## 五、修正后的路线

```
第 1 步  写 OIDC 代码(1 天,不依赖任何人)          ← 现在就能做
第 2 步  走 azureapprequest 注册应用(等 IT)        ← 和 IT 邮件一起推
第 3 步  找 Tech Center SSME 谈 SAQP 门槛(1 小时)   ← 优先级最高的对话
第 4 步  补安全:响应头、限流、CSRF、会话            ← 1–2 天
第 5 步  写安全文档 + 架构评审材料                    ← 2–3 天
第 6 步  迁到 SLB 管理的服务器并加固                  ← 等 IT
第 7 步  准备测试用户、跑扫描、出抓包说明              ← 等第 6 步
第 8 步  SAQP 正式评审                              ← 等 SAQP 团队排期
```

**关键判断:第 1、4、5 步我可以做,加起来约 4–6 天。第 6、8 步完全取决于 IT 的资源和排期,不在这条时间线上。**

---

## 六、这件事对 DGM 怎么说

**不要说"快好了"。要说:**

> "The application works and the security work I can do myself is a week. Getting it onto an SLB-managed server and through SAQP depends on IT resources and their schedule, and I cannot estimate that from where I sit — which is why the SSO ticket matters more than the feature work."

**这句话准确、不夸大、而且把球留在该在的地方。** DGM 听到的应该是"技术不是瓶颈,资源是",而不是"再过一周就能上线"。
