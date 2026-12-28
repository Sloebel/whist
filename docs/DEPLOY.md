# Deploying

1. Pick a time when nobody is playing.
2. On GitHub, open **Actions → Deploy → Run workflow** and keep the branch on `master`.
3. When the check passes, approve the deploy: **Review deployments → production → Approve and deploy**.
4. The function is deployed first, then the site. If the function fails, the site stays as it was.
5. Ask players to refresh the page.

To go back to an earlier version, revert the pull request on `master` and deploy again.

## Why the function and the site are deployed differently

They are hosted in different places:

- **Function**: runs on Firebase. The workflow uses `npm run firebase:deploy`, the same command as on your computer.
- **Site**: hosted on GitHub Pages. On your computer, `npm run deploy` pushes the build to the `gh-pages` branch with your GitHub login, and that push updates the site. A push made by a workflow with its built-in token [does not update the site](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site), so the workflow gives the build to GitHub Pages directly, without the `gh-pages` branch.

## One-time setup

### 1. Google Cloud

This lets the `production` environment of this repository deploy functions, with access that lasts for one run. No key is created.

Open [Cloud Shell](https://shell.cloud.google.com) with the project owner's account and paste:

```bash
(
set -e
PROJECT_ID=whist-d4d9b
REPO=Sloebel/whist
REPO_ID=144003661
gcloud config set project "$PROJECT_ID"
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')
ACCOUNT="github-deploy@$PROJECT_ID.iam.gserviceaccount.com"
POOL="projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github"

gcloud services enable iamcredentials.googleapis.com sts.googleapis.com
gcloud iam service-accounts create github-deploy --display-name="GitHub deploy"

# Sign-in: only this repository, and only its production environment
gcloud iam workload-identity-pools create github --location=global
gcloud iam workload-identity-pools providers create-oidc whist \
  --location=global --workload-identity-pool=github \
  --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub" \
  --attribute-condition="assertion.repository_id == '$REPO_ID' && assertion.ref == 'refs/heads/master'"
gcloud iam service-accounts add-iam-policy-binding "$ACCOUNT" \
  --role=roles/iam.workloadIdentityUser \
  --member="principal://iam.googleapis.com/$POOL/subject/repo:$REPO:environment:production"

# Permissions: deploy functions, and the few extra things the Firebase tool checks
gcloud iam roles create githubDeploy --project="$PROJECT_ID" --title="GitHub deploy" --stage=GA \
  --permissions=firebase.projects.get,serviceusage.services.use,serviceusage.services.enable,artifactregistry.repositories.get
for ROLE in roles/cloudfunctions.admin "projects/$PROJECT_ID/roles/githubDeploy"; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member="serviceAccount:$ACCOUNT" --role="$ROLE" --condition=None
done
for RUNTIME in "$PROJECT_NUMBER-compute@developer.gserviceaccount.com" "$PROJECT_ID@appspot.gserviceaccount.com"; do
  if gcloud iam service-accounts describe "$RUNTIME" >/dev/null 2>&1; then
    gcloud iam service-accounts add-iam-policy-binding "$RUNTIME" \
      --role=roles/iam.serviceAccountUser --member="serviceAccount:$ACCOUNT"
  fi
done

echo "GCP_WORKLOAD_IDENTITY_PROVIDER = $POOL/providers/whist"
echo "GCP_SERVICE_ACCOUNT = $ACCOUNT"
)
```

It stops at the first error. Before running it again, remove the lines that already worked.

### 2. GitHub

- **Settings → Environments → New environment**, named `production`: add yourself under **Required reviewers**, and allow only the `master` branch to deploy.
- **Settings → Environments → github-pages**: allow only the `master` branch to deploy.
- **Settings → Secrets and variables → Actions → Variables**: add the six `REACT_APP_*` settings from `.env`, and the two values printed by the Google Cloud step. None of them is a secret: the `REACT_APP_*` settings are part of the published site.
- **Settings → Pages → Source**: choose **GitHub Actions**. From then on `npm run deploy` no longer updates the site.
