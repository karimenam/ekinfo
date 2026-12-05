# Download checklist and Cloudflare Pages deployment

This project has no build step. The static site is in `public/`; the `/api/contact` Pages Function is in the root `functions/` directory. Pages forwards form submissions to a separate private Email Sending Worker through a Cloudflare service binding.

## Before downloading

- Have access to the Cloudflare account that will host the site and domain.
- Install Node.js with npm on the computer that will run Wrangler.
- Add the domain to Cloudflare and ensure its DNS is active there. You can connect it to Pages after the first deployment.
- Complete Cloudflare Email Sending onboarding for the sender domain and choose the recipient inbox (`CONTACT_TO`) and verified sender address (`CONTACT_FROM`).
- Download the **whole project** as a ZIP and extract it without changing its folder structure. Do not download only `public/`; the backend files are also required.

The extracted project should contain:

```text
public/                         Site files and assets
functions\api\contact.js        Pages form endpoint
workers\email-handler\          Private email Worker and its config
wrangler.toml                    Pages output and service-binding config
CLOUDFLARE.md                    This checklist
```

## Deploy from Windows PowerShell

Use Wrangler Direct Upload from the extracted project root. **Do not use the Cloudflare dashboard's drag-and-drop upload for this project:** dashboard drag-and-drop does not compile the `functions/` directory, so the contact endpoint would be missing.

1. Open PowerShell in the extracted project root and sign in:

   ```powershell
   npx wrangler@latest login
   npx wrangler@latest whoami
   ```

2. Create the Pages Direct Upload project if it does not already exist:

   ```powershell
   npx wrangler@latest pages project create
   ```

   When prompted, use `eks-info-tech` as the project name and `main` as the production branch. Direct Upload projects cannot later be converted to Git integration; switching would require creating a new Pages project.

3. Store the recipient and verified sender as Worker secrets. Wrangler will prompt for their values; do not put addresses or credentials in source files or the Pages build:

   ```powershell
   npx wrangler@latest secret put CONTACT_TO --config workers\email-handler\wrangler.toml
   npx wrangler@latest secret put CONTACT_FROM --config workers\email-handler\wrangler.toml
   ```

4. Deploy the private email Worker:

   ```powershell
   npx wrangler@latest deploy --config workers\email-handler\wrangler.toml
   ```

5. From the same project root, deploy Pages. Wrangler uses `public/` for the site and includes the root `functions/` directory:

   ```powershell
   npx wrangler@latest pages deploy public --project-name eks-info-tech --config wrangler.toml
   ```

6. In the Pages project settings, verify the `CONTACT_MAILER` service binding targets the `eks-info-tech-mailer` production Worker. The binding is also declared in `wrangler.toml`; redeploy Pages if you change the binding.
7. In **Workers & Pages → eks-info-tech → Custom domains**, add your domain or subdomain. Complete any DNS steps Cloudflare displays and wait for the domain and HTTPS certificate to become active.
8. Submit test briefs with no attachment and with a small PDF/image. Confirm delivery in the recipient inbox (including spam) and verify that failed submissions show an error.
9. After publishing, check the English/Bangla toggle, service images, custom-domain HTTPS, and the contact form on both desktop and mobile.

## Email and security notes

- Email Routing forwards inbound mail; it does **not** send website form submissions. The form uses Cloudflare Email Sending. Set up Email Routing separately only if you want an address on your domain to receive and forward replies.
- Follow Cloudflare Email Sending's domain-verification instructions exactly. Use a verified `CONTACT_FROM` address and a valid `CONTACT_TO` inbox.
- The Worker is not exposed on `workers.dev`; Pages reaches it through the service binding. Keep both email values as Worker secrets.
- The form accepts up to five files, 10 MB per file and 18 MB total. The Worker limits submissions to five requests per minute per visitor IP; Cloudflare's Worker limiter is approximate per location. Add a Cloudflare WAF rate-limit rule for `POST /api/contact` for stronger edge protection.
- Direct Upload does not automatically publish future edits. The weekly stories section is static content, not a CMS or automatic news feed; add each new story to the site (and its Bangla translation) and redeploy Pages. Keep the extracted project as your working copy. Redeploy the email Worker if its code or configuration changes.

## Cloudflare references

- [Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)
- [Pages Functions deployment](https://developers.cloudflare.com/pages/functions/get-started/)
- [Pages Functions and service bindings](https://developers.cloudflare.com/pages/functions/bindings/)
- [Cloudflare Pages deployment configuration](https://developers.cloudflare.com/pages/configuration/build-configuration/)
- [Workers Email Sending binding](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/)
- [Email Sending domain setup](https://developers.cloudflare.com/email-service/configuration/domains/)
- [Cloudflare Email Routing](https://developers.cloudflare.com/email-routing/)
