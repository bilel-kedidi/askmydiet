# askmydiet.com (www)

The marketing and legal site: landing page, Privacy Policy, Terms of Use, Support and "Delete your account" (the last one is
required by Google Play). Plain HTML and CSS, English and French in the same page (it picks the visitor's language, with an
EN/FR switch). No framework and no build step on the host.

- Text lives in `build.py`. Edit it, run `python3 build.py`, commit the generated HTML.
- **Placeholders** (yellow in the browser) still need your legal name, address, country and so on. `python3 build.py --check` lists
  them and fails until they are filled in; run it before publishing.
- The pages are a template, not legal advice. Have a lawyer read the Privacy Policy and Terms before launch, and have a native
  speaker read the French.
- `_headers` sets security headers and caching (Cloudflare Pages and Netlify read it).

## Deploying (free)

Any static host works. With Cloudflare Pages or Netlify: connect the repository, set the build output directory to `website`,
no build command. Then add the custom domains `askmydiet.com` and `www.askmydiet.com` (redirect one to the other) and let the
host issue the certificate. The App Store and Play Console need these URLs:

| What | URL |
|---|---|
| Privacy Policy | https://askmydiet.com/privacy/ |
| Terms of Use | https://askmydiet.com/terms/ |
| Support | https://askmydiet.com/support/ |
| Account deletion (Google Play) | https://askmydiet.com/delete-account/ |

Set up `support@askmydiet.com` and `privacy@askmydiet.com` (the pages promise them) with your domain's email provider.
Preview locally: `python3 -m http.server 8090 --directory website`.
