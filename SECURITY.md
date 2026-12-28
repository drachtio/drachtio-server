# Security Policy

## Reporting a vulnerability

Please do not report security problems in public issues, pull requests or discussions.

Report them privately through GitHub: open the [Security tab](https://github.com/drachtio/drachtio-server/security) of this repository and choose **Report a vulnerability**. The report is visible only to you and the maintainers.

A useful report includes:

- the version, tag or commit you tested
- the configuration that matters (transports, whether an application was connected, how the admin port is bound)
- the steps or packets that trigger the problem
- what happened: a crash, a request that should have been refused, data that should not have been disclosed

## What to expect

We will confirm that we received the report, tell you whether we can reproduce it, and work with you in the private advisory on the fix and on when to publish. Reporters are credited in the published advisory unless they ask not to be.

## Supported versions

Fixes are made on the `main` branch and included in the next tagged release. Older releases do not receive security fixes.
