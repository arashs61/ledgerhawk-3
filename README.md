# Subscription schema

`001_nile_subscriptions.sql` is an additive, Nile-test-only schema. Apply it once
to a backed-up PostgreSQL database through the host's migration process. The app
does not create or alter tables at request time, and the existing Better Auth
migrations are intentionally untouched.

The checkout remains disabled unless the deployment explicitly sets:

```text
BILLING_MODE=nile
BILLING_TEST_DEPLOYMENT=true
```

Those values are for the test deployment only. There is no Mainnet activation
path in this release. The database must also have the existing Better Auth
schema applied before the app can sign users in.
