# TCC — Use 八题

## 答案速查

| 题 | 答案 |
|---|---|
| 1. Distributed commercially to 3rd parties? | **`No`** |
| 2. Who will use this application? | **`Schlumberger Employees` + `Schlumberger Contractors`** |
| 3. Who will the application be distributed to? | **`Employees` + `Contractors`**(有 `Internal only` 就选那个) |
| 4. Methods of distribution | **`Distributed to Application Server`** |
| 5. Country from which distributed | **`Ireland`** |
| 6. Downloadable/distributable components? | **`Yes`** ⚠️ |
| 7. Globally or limited geography? | **`Limited geography`** |
| 8. Benefit of US Embargo countries? | **`No`** |

---

## 第 6 题是坑 —— 说清楚

**它的例子写着 "cookies, applets, client software, plugin download"。**

**而我们确实设了两个 cookie。** **所以答 `Yes`。**

**但不只是因为"有 cookie",而是因为一致性:**

```
DPQP Q5   已经勾了 Persistent online identifiers (e.g., cookies)
TCC Q6    这里答 No  →  两份表互相矛盾
```

**而两份表矛盾,会让人怀疑其他所有答案的正确性 —— 那个代价远大于多勾一个 Yes。**

**补充说明(如果有地方写):**

```
Two first-party cookies required for authentication: an 8-hour session cookie and a
10-minute sign-in cookie. Both are HttpOnly and SameSite=Lax, and Secure over HTTPS.
No third-party cookies, no analytics and no tracking pixels. No client software,
applet or plugin is downloaded.
```

---

## 第 4 题为什么不选 "No distribution"

**那个选项的括号里写着 `(SaaS/Cloud Native App)`,和 Dev Q1 的
`Hosted Web App (Dedicated Real or Virtual Server)` 直接冲突。**

**而这个应用确实要部署到一台服务器上 —— "Distributed to Application Server" 是事实,不是解释。**

---

## 第 5 题:爱尔兰

**题目原话:"For servers, the location from which the software will be
installed/downloaded for installation would be listed."**

**所以问的是服务器在哪,不是代码在哪写的。**

**答案 `Ireland`,和你 VM 申请里的 `North Europe` 必须一致。** **如果改了区域,这两处要一起改。**
