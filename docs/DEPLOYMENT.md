# Deployment plan

After review, push to GitHub and inspect both CI jobs. Connect the repository to Vercel with root `frontend`, build command `npm run build` and output directory `dist`. Vite copies public/data into the build. Publish only reviewed JSON and credits.

A future Actions job could validate new snapshots and trigger a rebuild. The current manual workflow only reports status. Verify free build minutes, bandwidth, file limits, API quotas and license terms before enabling updates.
