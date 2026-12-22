from pathlib import Path
from urllib.parse import urlparse


class LocalRecordings:
    def __init__(self, folder: str):
        self.folder = Path(folder).resolve()
        self.folder.mkdir(parents=True, exist_ok=True)

    def save(self, key: str, wav: bytes) -> str:
        path = self.folder / f"{key}.wav"
        tmp = path.with_suffix(".tmp")
        tmp.write_bytes(wav)
        tmp.replace(path)
        return path.as_uri()

    def load(self, url: str) -> bytes:
        # Look up by name in our own folder; never trust a stored absolute path.
        return (self.folder / Path(urlparse(url).path).name).read_bytes()

    def delete(self, url: str) -> None:
        (self.folder / Path(urlparse(url).path).name).unlink(missing_ok=True)


class S3Recordings:
    def __init__(self, uri: str, region: str, client=None):
        p = urlparse(uri)
        self.bucket, self.prefix = p.netloc, p.path.strip("/")
        if client is None:
            import boto3
            client = boto3.client("s3", region_name=region)
        self._s3 = client

    def save(self, key: str, wav: bytes) -> str:
        name = f"{self.prefix}/{key}.wav".lstrip("/")
        self._s3.put_object(Bucket=self.bucket, Key=name, Body=wav, ContentType="audio/wav",
                            ServerSideEncryption="AES256")
        return f"s3://{self.bucket}/{name}"

    def load(self, url: str) -> bytes:
        p = urlparse(url)
        return self._s3.get_object(Bucket=p.netloc, Key=p.path.lstrip("/"))["Body"].read()

    def delete(self, url: str) -> None:
        p = urlparse(url)
        self._s3.delete_object(Bucket=p.netloc, Key=p.path.lstrip("/"))
