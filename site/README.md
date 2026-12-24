# fareez.art — 2026 redesign

The new fareez.art, built as a static site from the pages designed on the Claude canvas
("fareez.art website design"). The old Next.js site at the root of this repo is untouched.

## Build and preview

```bash
cd site
npm install
npm run build     # writes dist/
npm run serve     # http://localhost:4410
```

`dist/` is the whole website.

## Publishing

fareez.art is served from the S3 bucket `fareezart` through CloudFront (distribution
`E1WZ1XAA7GB7UA`) in AWS account 180357872521.

- **Automatic:** every push to `main` that changes `site/` runs `.github/workflows/deploy-site.yml`,
  which builds the site and runs `deploy/upload.sh`. It signs in to AWS as the
  `fareez-art-github-deploy` role (`deploy/github-deploy-role.yaml`), which only `main` of this repo
  can use, and only to upload to the bucket and refresh CloudFront. It can also be run by hand from
  the Actions tab.
- **By hand:** `npm run build && ./deploy/upload.sh` with AWS credentials for that account.

`upload.sh` removes files that are no longer in the build. Missing pages show `404.html`.

www.fareez.art is sent to the same page on fareez.art, and `/index.html` to `/`, with a permanent
(301) redirect, by the CloudFront Function `fareez-art-www-redirect` (`deploy/www-redirect.js`). It is set up in AWS, not
by the workflow, so a change to that file needs publishing to CloudFront by hand.

## How it works

- `src/pages/*.dc.html` are the canvas pages, copied as they are. Each one is an HTML template plus a
  small React class (`class Component extends DCLogic`).
- `build.mjs` turns each page into a real HTML file: it rewrites canvas links (`Books.dc.html` →
  `/books.html`) and image urls (`/_blob/<id>` → `/images/<name>.jpg`), renders the page to HTML so it
  shows before any script runs and search engines can read it, and adds titles, descriptions,
  social tags, a sitemap and robots.txt.
- `runtime/dc-lite.js` reads the page templates (loops, conditions, click handlers). The build uses it
  to write the HTML, and the browser uses it to make the same page interactive (theme switch,
  filters, forms, scroll effects).
- `src/static/` is copied into `dist/` as is: the favicon, the not-found page (`404.html`), the phone menu (`assets/site-menu.js`,
  `assets/site.css`), which the canvas pages hide below 760px wide, and `assets/site-forms.js`, which
  sends the forms.

## The forms

The Contact and Workshops forms post to a small form service in `forms/`, which emails each message
through Amazon SES. The email comes from `website@fareez.art`, and its Reply-To is the visitor, so
replying answers them directly.

- `forms/index.mjs`: the service (an AWS Lambda function). It checks the page it came from, the name
  and email, and drops spam quietly (a hidden field bots fill in, and forms sent within 2.5 seconds).
- `forms/template.yaml`: the AWS setup in the fareez.art account (ap-southeast-2): the SES sending
  domain and its DKIM records in Route 53, the function, and its public URL.
- `forms/deploy.sh`: deploys it and saves the URL to `forms/endpoint.txt`, which the build puts into
  every page. Without an endpoint the build warns, and the forms show an error instead of a fake
  thank-you.

```bash
TO_ADDRESS=inbox@example.com ./forms/deploy.sh   # once, and after changing forms/
npm run build                                    # then upload dist/
```

To try the forms locally without AWS (messages are printed instead of emailed):

```bash
npm run forms:dev                                        # http://localhost:4411
FORM_ENDPOINT=http://localhost:4411 npm run build && npm run serve
```

Run `npm run build` again without `FORM_ENDPOINT` before uploading, so the pages don't point at
localhost.

## Updating a page from the canvas

1. Copy the changed `.dc.html` file from the canvas into `src/pages/`.
2. If it uses a new image, put the file in `src/images/` and add its canvas asset id to `IMAGES` in
   `build.mjs` (the build stops and names any image it does not know).
3. A new page also needs an entry in `PAGES` in `build.mjs`.
4. `npm run build` and check it with `npm run serve`.

## Before going live

- The form service is deployed (stack `fareez-art-forms`, ap-southeast-2) and `forms/endpoint.txt`
  holds its address. It only accepts forms from https://fareez.art and https://www.fareez.art, so the
  forms can't be tested from localhost against it: use `npm run forms:dev` for that.
- `hello@fareez.art` (the email link on the Contact page) has no mailbox: fareez.art has no MX
  records, so mail to it bounces. Set up email for the domain or change the link.
- Placeholders such as `[YEAR]` and `[AGE RANGE]` are still in some pages.
- Some work on the Work, Animation, Cartoons and book-spread pages is design stand-in content.
