# Certificates that are safe to publish

These are public material: a certificate and the intermediate that signs it. The private key is not
here and never will be - it is generated on the server and stays there.

    chg.portal.wec.slb.com.crt             the server certificate
    chg.portal.wec.slb.com.fullchain.pem   server certificate + SLB Issuing CA1, in that order

Issued 2026-12-08, expires 2028-01-02, by SLB Issuing CA1 (Schlumberger Root CA2). The key for
this certificate was generated on the server itself, so it never left /etc/pki/tls/private.
The intermediate came from the AppViewX group's CA bundle (SLB Issuing Ca1.p7b); the
leaf's AIA names the same CA, and the chain verifies against Root CA2.

Renewal: re-use the same key and CSR (`certs/chg.portal.wec.slb.com.key`), submit through
AppViewX with the same template, replace the two files here.
