"""Ephemeral TLS material for the loopback-only test services."""
import ssl,socket,subprocess,threading,os,tempfile,base64,struct,datetime,hashlib
from pathlib import Path
from cryptography import x509
from cryptography.hazmat.primitives import hashes,serialization
from cryptography.hazmat.primitives.asymmetric import rsa
root=Path(__file__).resolve().parent
utc=datetime.datetime.now(datetime.timezone.utc)
priv=rsa.generate_private_key(public_exponent=65537,key_size=2048)
name=x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME,"study.shiti.invalid")])
cert=x509.CertificateBuilder().subject_name(name).issuer_name(name).serial_number(x509.random_serial_number()).public_key(priv.public_key()).not_valid_before(utc-datetime.timedelta(days=1)).not_valid_after(utc+datetime.timedelta(days=2)).sign(priv,hashes.SHA256())
token=os.urandom(16)
pin=cert.fingerprint(hashes.SHA256())
def read(s,n):
    b=b''
    while len(b)<n:
        t=s.recv(n-len(b))
        if not t:raise EOFError()
        b+=t
    return b
