# Running it on AWS

One small server in Ohio (`us-east-2`) runs the backend, the owner app, a PostgreSQL database and automatic HTTPS. Everything is described
in `deploy/stack.yaml` and driven by `deploy/deploy.py`, which needs Python with `boto3` and an AWS sign-in.

**Cost:** about $18 a month at list price (server $12, public address $4, disk $2), plus Claude, Polly and Transcribe
by use. Check that your credit covers EC2, EBS, VPC, S3, CloudWatch, Bedrock, Polly and Transcribe. Whatever it doesn't
cover is charged to your card.

## Set up

```powershell
$env:AWS_PROFILE = "your-profile"
python deploy/deploy.py up --plan
python deploy/deploy.py up --email you@example.com
python deploy/deploy.py release
python deploy/deploy.py status
```

`--plan` lists what would be created and creates nothing. AWS emails you a link to confirm before it sends alerts. The
dashboard password is the `ADMIN_PASSWORD` line of the encrypted parameter `/phone-agent/env`, in Systems Manager →
Parameter Store.

There are two addresses, and `status` prints both:

- **Owner app:** `https://<ip>.sslip.io`. Twilio uses this one too.
- **Your dashboard:** the same with `desk.` in front.

sslip.io is a free public name service. Before real customers rely on it, point your own domain at the server: both
`agent.example.com` and `desk.agent.example.com`. Then `set DOMAIN=agent.example.com` and `release`.

## Turn on the real AI

New servers start in practice mode, because Claude on Bedrock needs three things from you:

1. In the Bedrock console's model catalog, open the Claude model and complete Anthropic's use-case form and the agreement.
2. If calls fail with `Error 002: Access to Bedrock models is not allowed for this account`, the account itself is blocked.
   Open an AWS Support case with the account ID, Region, model and exact message.
3. The server uses Claude Opus 5.5. Opus 5.6 is refused until you opt in to
   [data retention](https://docs.aws.amazon.com/bedrock/latest/userguide/data-retention.html), which keeps callers' words
   for up to 30 days and lets AWS staff review them.

Then:

```powershell
python deploy/deploy.py set LLM_PROVIDER=bedrock
python deploy/deploy.py release
```

## Connect Twilio

```powershell
python deploy/deploy.py set TWILIO_ACCOUNT_SID
python deploy/deploy.py set TWILIO_AUTH_TOKEN
python deploy/deploy.py set SMS_PROVIDER=twilio
python deploy/deploy.py business businesses/private/motel.yaml
python deploy/deploy.py release
```

The first two ask for the value without showing it. Then follow the [first test](first-test.md).

## Speech in Ohio

- **Voice:** Ohio has only Polly's older "standard" voices, which sound more robotic than its neural ones. ElevenLabs sounds
  better but is billed separately: set `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` and `TTS_PROVIDER=elevenlabs`.
- **Hearing:** Transcribe took about 1.6 seconds to decide a caller had finished speaking. Deepgram is built to be faster and
  is billed separately: set `DEEPGRAM_API_KEY` and `STT_PROVIDER=deepgram`.

## Releasing

`release` sends the last **commit**, builds it, waits up to 6 minutes for live calls to finish, switches over, and goes back
to the previous version if the new one isn't healthy. From GitHub, use Actions → Deploy → Run workflow. That needs the
deploy role, which GitHub identifies by numeric IDs:

```powershell
gh api repos/OWNER/NAME --jq '"\(.owner.login)@\(.owner.id)/\(.name)@\(.id)"'
python deploy/deploy.py up --repo OWNER@123/NAME@456
```

Save the `DeployRole` output as the repository variable `AWS_DEPLOY_ROLE_ARN`.

After changing a table in `app/db.py`, create a migration against a PostgreSQL database and commit it; it runs at start-up:
`alembic revision --autogenerate -m "what changed"`.

## Backups, alerts and limits

- **Backups:** every hour to S3, kept 30 days. Up to an hour of bookings could be lost if the server's disk died.
- **Restore** in a Session Manager shell on the server (`sudo -i` first), after stopping the app:

  ```bash
  docker stop phone-agent-app-1
  aws s3 cp s3://BUCKET/backups/2026/12/31/1207.dump - | docker exec -i phone-agent-db-1 pg_restore -U agent -d agent --clean --if-exists
  docker start phone-agent-app-1
  ```

- **Alerts** by email: server down, app error, or no backup for 3 hours.
- **Recordings and transcripts** are kept as long as each business chooses in its settings. The default is until someone
  deletes them. A restored backup can bring back transcripts deleted since; recordings are not in the backups.
- **One server:** if it fails, calls to the AI fail until it's back. Staff-first forwarding keeps the business reachable.
  A second server or RDS is the next step when several businesses depend on this.
- The server can't be terminated by accident. To remove everything, turn off its termination protection, delete the
  `phone-agent` stack, then delete the bucket and `/phone-agent/env` by hand.
