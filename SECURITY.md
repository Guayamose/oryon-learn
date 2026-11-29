# Security policy

Oryon Learn is a personal open source project maintained by one person in their spare time. Security reports are welcome and are handled with care, on a best-effort basis.

## Supported versions

Only the latest version of the `main` branch receives security fixes.

## Scope

In scope:

- **Platform code**: the Astro site, its React components and interactives, the rendering of lessons, the in-browser Python runtime (Pyodide worker), progress import and export, search, and the build and setup scripts.
- **Local lab** (`npm run lab`): the Jupyter server that the platform starts on `127.0.0.1` with a token stored in `.lab/token`, and the way lesson pages connect to it. Examples: a page or origin that can run code in the lab without the token, a token that leaks out of the machine, or a lab that becomes reachable from other hosts.
- **Third-party files shipped in this repository** (see [NOTICE.md](NOTICE.md)), when the problem comes from how they are bundled or modified here.

Out of scope:

- **Errors in the content of a lesson**, including the lessons about security. Report them with the [errata form](https://github.com/Guayamose/oryon-learn/issues/new?template=errata.yml).
- Code that you run on purpose: Python cells in the browser and in the local lab execute the code they contain. The lab runs with the permissions of your user account; run only code you trust.
- Vulnerabilities in npm dependencies, Pyodide, Jupyter or other upstream projects. Report them upstream. If this repository ships an affected version, a regular issue or pull request that updates it is enough.
- Findings that require an already compromised machine or physical access to it.

## How to report

Please do not open a public issue for a vulnerability.

Use GitHub Private Vulnerability Reporting: open the **Security** tab of the repository and choose **Report a vulnerability**, or go directly to <https://github.com/Guayamose/oryon-learn/security/advisories/new>.

Include, if you can:

- the affected component, file or page, and the commit you tested;
- the steps to reproduce it, with a harmless proof of concept (for example a `print` or an `alert`);
- the impact you expect and any idea for a fix.

## What to expect

- There is no bug bounty and no guaranteed response time.
- You will receive an acknowledgement once the report has been read, and updates in the same private advisory.
- Valid reports are fixed as time allows and disclosed through a GitHub security advisory. You will be credited unless you prefer otherwise.
- Please keep the report private until a fix is published or you have agreed on a date for disclosure.
