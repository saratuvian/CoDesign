import os

import firebase_admin
from firebase_admin import credentials, firestore


_firebase_app = None
_firestore_client = None


def _initialize_firebase_admin():
    global _firebase_app

    if _firebase_app is not None:
        return _firebase_app

    credentials_path = os.getenv("GOOGLE_APPLICATION_CREDENTIALS")
    if not credentials_path:
        raise RuntimeError("GOOGLE_APPLICATION_CREDENTIALS is not set")

    if not os.path.exists(credentials_path):
        raise RuntimeError(
            f"Firebase credentials file not found at {credentials_path}"
        )

    try:
        _firebase_app = firebase_admin.get_app()
        return _firebase_app
    except ValueError:
        pass

    cred = credentials.Certificate(credentials_path)
    _firebase_app = firebase_admin.initialize_app(cred)
    return _firebase_app


def get_firestore_client():
    global _firestore_client

    if _firestore_client is not None:
        return _firestore_client

    _initialize_firebase_admin()
    _firestore_client = firestore.client()
    return _firestore_client