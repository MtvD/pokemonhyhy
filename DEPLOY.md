# Deploy to Vercel Hobby

This repository is a static HTML/CSS/JavaScript project. Deploy it with Vercel's Git integration; there is no AWS, Docker, PHP runtime, database, or GitHub Actions deployment workflow.

1. Import `MtvD/pokemonhyhy` into the Vercel Hobby team.
2. Set the Root Directory to the repository root and Framework Preset to **Other**.
3. Leave Build Command and Install Command empty. Set Output Directory to `.`.
4. Deploy. Git pushes create Preview deployments; pushes to the configured production branch create Production deployments. No environment variables are required.

It is a frontend demo: values are simulated in the browser. The former PHP/MySQL API files are not used by the static site and are not deployed as API functions. Persistent multi-device data requires an external database/API or a separate migration to Vercel Functions and a managed database.
