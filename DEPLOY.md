# Deploy to Vercel Hobby

1. Commit these static project files to the GitHub repository (or copy them into the repository root).
2. In Vercel, import `MtvD/pokemonhyhy`. If this demo remains in a subfolder, set Root Directory to `pokemon-vercel-demo`.
3. Select **Other** as Framework Preset. Leave Build Command and Install Command empty. Set Output Directory to `.`.
4. Deploy. Git pushes create Preview deployments; the configured production branch creates Production deployments. No environment variables or database are required.

This is a frontend demo: values are simulated in the browser. The former PHP/MySQL APIs cannot run as written on Vercel's static hosting. Persistent multi-device data requires an external database/API or a separate migration to serverless functions and a managed database.
