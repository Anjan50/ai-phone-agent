"""Set up and release to AWS. Needs boto3 and an AWS sign-in (AWS_PROFILE).

  up [--repo OWNER@ID/NAME@ID] [--email YOU]   create or update the AWS resources, and the settings on first run
  release                                send the current commit to the server
  set KEY[=VALUE]                        change a setting (asks for the value, hidden, if you leave it out); then release
  business FILE.yaml                     upload a real business file; then release
  status                                 address, health and alarms
"""
import argparse
import getpass
import io
import json
import secrets
import subprocess
import sys
import tarfile
import time
import urllib.request
from pathlib import Path

import boto3
from botocore.exceptions import ClientError

ROOT = Path(__file__).resolve().parent.parent
STACK, REGION = "phone-agent", "us-east-2"
AMI = "/aws/service/canonical/ubuntu/server/24.04/stable/current/arm64/hvm/ebs-gp3/ami-id"
aws = lambda name: boto3.client(name, region_name=REGION)  # noqa: E731


def stack() -> dict | None:
    try:
        return aws("cloudformation").describe_stacks(StackName=STACK)["Stacks"][0]
    except ClientError as e:
        if "does not exist" in str(e):
            return None
        raise


def outputs() -> dict:
    s = stack() or sys.exit("Not set up yet. Run: python deploy/deploy.py up")
    return {o["OutputKey"]: o["OutputValue"] for o in s.get("Outputs", [])}


def read_env() -> dict:
    text = aws("ssm").get_parameter(Name=f"/{STACK}/env", WithDecryption=True)["Parameter"]["Value"]
    return dict(line.split("=", 1) for line in text.splitlines() if "=" in line)


def write_env(env: dict) -> None:
    if any("\n" in v or "'" in v or "$" in v for v in env.values()):
        sys.exit("Values can't contain line breaks, quotes or $.")
    aws("ssm").put_parameter(Name=f"/{STACK}/env", Type="SecureString", Overwrite=True,
                             Value="\n".join(f"{k}={v}" for k, v in env.items()))


def up(a) -> None:
    cfn, ec2 = aws("cloudformation"), aws("ec2")
    params = {"GitHubRepo": a.repo, "AlertEmail": a.email}
    if old := stack():
        # Keep what exists: a newer image here would replace the server and its database.
        params = {p["ParameterKey"]: params.get(p["ParameterKey"]) or p["ParameterValue"] for p in old["Parameters"]}
    else:
        vpc = ec2.describe_vpcs(Filters=[{"Name": "is-default", "Values": ["true"]}])["Vpcs"][0]["VpcId"]
        subnets = ec2.describe_subnets(Filters=[{"Name": "vpc-id", "Values": [vpc]},
                                                {"Name": "default-for-az", "Values": ["true"]}])["Subnets"]
        params |= {"VpcId": vpc, "SubnetId": sorted(subnets, key=lambda s: s["AvailabilityZone"])[0]["SubnetId"],
                   "ImageId": aws("ssm").get_parameter(Name=AMI)["Parameter"]["Value"]}
    kind = "UPDATE" if old else "CREATE"
    name = f"c{int(time.time())}"
    cfn.create_change_set(StackName=STACK, ChangeSetName=name, ChangeSetType=kind, Capabilities=["CAPABILITY_IAM"],
                          TemplateBody=(ROOT / "deploy" / "stack.yaml").read_text(encoding="utf-8"),
                          Parameters=[{"ParameterKey": k, "ParameterValue": v or ""} for k, v in params.items()])
    while (c := cfn.describe_change_set(StackName=STACK, ChangeSetName=name))["Status"].endswith(("PENDING", "PROGRESS")):
        time.sleep(2)
    if c["Status"] == "FAILED":
        cfn.delete_change_set(StackName=STACK, ChangeSetName=name)
        if "didn't contain changes" not in c["StatusReason"] and "No updates" not in c["StatusReason"]:
            sys.exit(c["StatusReason"])
        print("AWS resources are already up to date.")
    else:
        for x in (y["ResourceChange"] for y in c["Changes"]):
            print(f"  {x['Action']:7}{x['ResourceType']:34}{x['LogicalResourceId']}"
                  f"{'  REPLACES IT' if x.get('Replacement') == 'True' else ''}")
        if old and any(y["ResourceChange"]["LogicalResourceId"] == "Server" and
                       y["ResourceChange"].get("Replacement") in ("True", "Conditional") for y in c["Changes"]):
            sys.exit("Stopped: this would replace the server and its database. Nothing was changed.")
        if a.plan:
            cfn.delete_change_set(StackName=STACK, ChangeSetName=name)
            if not old:
                cfn.delete_stack(StackName=STACK)  # an empty placeholder, nothing was created
            return print("Plan only; nothing was created.")
        cfn.execute_change_set(StackName=STACK, ChangeSetName=name)
        cfn.get_waiter(f"stack_{kind.lower()}_complete").wait(StackName=STACK, WaiterConfig={"Delay": 5})
    out = outputs()
    try:
        read_env()
    except aws("ssm").exceptions.ParameterNotFound:
        write_env({
            "DOMAIN": out["Address"].replace(".", "-") + ".sslip.io", "SECRET_KEY": secrets.token_urlsafe(48),
            "ADMIN_PASSWORD": secrets.token_urlsafe(15), "POSTGRES_PASSWORD": secrets.token_hex(24),
            "AWS_REGION": REGION, "LLM_PROVIDER": "practice", "LLM_MODEL": "global.anthropic.claude-opus-5-5",
            "LLM_EFFORT": "low", "STT_PROVIDER": "transcribe", "TTS_PROVIDER": "polly", "POLLY_ENGINE": "standard",
            "SMS_PROVIDER": "log", "RECORDING_STORE": f"s3://{out['Bucket']}/calls"})
    print("Ready. Next: python deploy/deploy.py release")


def release(_) -> None:
    out = outputs()
    sha = subprocess.check_output(["git", "rev-parse", "--short=12", "HEAD"], cwd=ROOT, text=True).strip()
    # Only committed files go: no local .env, data or private business files.
    data = subprocess.check_output(["git", "-c", "core.autocrlf=false", "archive", "--format=tar.gz", "HEAD"], cwd=ROOT)
    with tarfile.open(fileobj=io.BytesIO(data)) as t:
        assert "Dockerfile" in t.getnames()
    key = f"releases/{sha}.tar.gz"
    aws("s3").put_object(Bucket=out["Bucket"], Key=key, Body=data)
    script = (ROOT / "deploy" / "server.sh").read_text(encoding="utf-8").replace("\r", "")
    ssm = aws("ssm")
    send = dict(InstanceIds=[out["Server"]], DocumentName="AWS-RunShellScript", TimeoutSeconds=600, Parameters={
        "executionTimeout": ["1800"], "commands": [
            "for i in $(seq 60); do [ -e /opt/phone-agent/ready ] && break; sleep 10; done",
            f"cat > /tmp/server.sh <<'END_OF_SERVER_SH'\n{script}\nEND_OF_SERVER_SH",
            f"bash /tmp/server.sh {out['Bucket']} {key} {STACK} {REGION}"]})
    for attempt in range(30):  # a brand-new server takes a few minutes to check in
        try:
            cmd = ssm.send_command(**send)["Command"]["CommandId"]
            break
        except ssm.exceptions.InvalidInstanceId:
            time.sleep(10)
    else:
        sys.exit("The server isn't answering Systems Manager.")
    print(f"Releasing {sha} ...", flush=True)
    while True:
        time.sleep(5)
        try:
            r = ssm.get_command_invocation(CommandId=cmd, InstanceId=out["Server"])
        except ssm.exceptions.InvocationDoesNotExist:
            continue
        if r["Status"] not in ("Pending", "InProgress", "Delayed"):
            break
    print(r["StandardOutputContent"][-3000:])
    if r["Status"] != "Success":
        sys.exit(f"{r['Status']}\n{r['StandardErrorContent'][-3000:]}")


def set_value(a) -> None:
    key, eq, value = a.pair.partition("=")
    env = read_env()
    env[key] = value if eq else getpass.getpass(f"{key} (hidden): ")
    write_env(env)
    print(f"{key} saved. Run `python deploy/deploy.py release` to apply it.")


def business(a) -> None:
    aws("s3").upload_file(a.file, outputs()["Bucket"], f"businesses/{Path(a.file).name}")
    print("Uploaded. Run `python deploy/deploy.py release` to load it.")


def status(_) -> None:
    url = f"https://{read_env()['DOMAIN']}"
    print(f"Owner app:      {url}\nYour dashboard: {url.replace('://', '://desk.')}")
    try:
        print("health:", json.load(urllib.request.urlopen(url + "/healthz", timeout=10)))
    except Exception as e:
        print("health: FAILED", e)
    for x in aws("cloudwatch").describe_alarms(AlarmNamePrefix=STACK)["MetricAlarms"]:
        print(f"alarm {x['StateValue']:18}{x['AlarmDescription']}")


p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
sub = p.add_subparsers(required=True)
c = sub.add_parser("up"); c.set_defaults(f=up)  # noqa: E702
c.add_argument("--repo", default=""), c.add_argument("--email", default=""), c.add_argument("--plan", action="store_true")
sub.add_parser("release").set_defaults(f=release)
c = sub.add_parser("set"); c.set_defaults(f=set_value); c.add_argument("pair")  # noqa: E702
c = sub.add_parser("business"); c.set_defaults(f=business); c.add_argument("file")  # noqa: E702
sub.add_parser("status").set_defaults(f=status)
if __name__ == "__main__":
    args = p.parse_args()
    args.f(args)
