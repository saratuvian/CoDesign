import os
from uuid import uuid4
from flask import Flask, jsonify, request
from dotenv import load_dotenv
from assistant_orchestrator import generate_assistant_reply
from services.assistant_chat_service import AssistantChatService

from services.aps_service import (
    get_aps_token,
    create_bucket_if_needed,
    upload_file_signed_s3,
    get_signed_s3_download_url,
    get_object_details,
    to_base64_urn, 
    translate_to_viewer,
    get_manifest,
    get_viewer_token
)

load_dotenv()

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
APS_BUCKET_KEY = os.getenv("APS_BUCKET_KEY")
LLM_PROVIDER = (os.getenv("LLM_PROVIDER") or "gemini").strip().lower()
ALLOWED_FRONTEND_ORIGIN = "http://localhost:3000"

app = Flask(__name__)
assistant_chat_service = AssistantChatService()

if LLM_PROVIDER == "groq":
    if os.getenv("GROQ_API_KEY"):
        app.logger.info("Assistant provider configured: groq")
    else:
        app.logger.warning("Assistant provider is groq but GROQ_API_KEY is not set.")
else:
    if os.getenv("GEMINI_API_KEY"):
        app.logger.info("Assistant provider configured: gemini")
    else:
        app.logger.warning("Assistant provider is gemini but GEMINI_API_KEY is not set.")


@app.route("/api/assistant/chat", methods=["POST", "OPTIONS"])
def api_assistant_chat():
    if request.method == "OPTIONS":
        response = jsonify({"ok": True})
        response.headers["Access-Control-Allow-Origin"] = ALLOWED_FRONTEND_ORIGIN
        response.headers["Access-Control-Allow-Headers"] = "Content-Type"
        response.headers["Access-Control-Allow-Methods"] = "POST, OPTIONS"
        return response

    try:
        payload = request.get_json(silent=True) or {}
        message = str(payload.get("message", "")).strip()
        context = payload.get("context")

        if context is not None and not isinstance(context, dict):
            response = jsonify({"error": "context must be an object"})
            response.headers["Access-Control-Allow-Origin"] = ALLOWED_FRONTEND_ORIGIN
            return response, 400

        if not message:
            response = jsonify({"error": "message is required"})
            response.headers["Access-Control-Allow-Origin"] = ALLOWED_FRONTEND_ORIGIN
            return response, 400

        context_data = context or {}
        project_id = str(context_data.get("projectId", "")).strip()
        user_uid = str(context_data.get("userUid") or context_data.get("uid") or "").strip()

        if not project_id:
            response = jsonify({"error": "context.projectId is required"})
            response.headers["Access-Control-Allow-Origin"] = ALLOWED_FRONTEND_ORIGIN
            return response, 400

        if not user_uid:
            response = jsonify({"error": "context.userUid is required"})
            response.headers["Access-Control-Allow-Origin"] = ALLOWED_FRONTEND_ORIGIN
            return response, 400

        request_id = f"req_{uuid4().hex}"
        studio_id = str(context_data.get("studioId", "")).strip() or "unknown"
        user_name = str(context_data.get("userName") or "משתמש").strip() or "משתמש"
        user_role = str(context_data.get("role") or "unknown").strip() or "unknown"

        assistant_chat_service.save_message(
            project_id=project_id,
            studio_id=studio_id,
            user_uid=user_uid,
            user_name=user_name,
            user_role=user_role,
            author="user",
            text=message,
            request_id=request_id,
        )

        reply_text = generate_assistant_reply(message, context)

        assistant_chat_service.save_message(
            project_id=project_id,
            studio_id=studio_id,
            user_uid=user_uid,
            user_name=user_name,
            user_role=user_role,
            author="assistant",
            text=reply_text,
            request_id=request_id,
        )

        response = jsonify(
            {
                "reply": reply_text,
            }
        )
        response.headers["Access-Control-Allow-Origin"] = ALLOWED_FRONTEND_ORIGIN
        return response
    except Exception as e:
        app.logger.exception("Error in /api/assistant/chat")
        response = jsonify({"error": str(e)})
        response.headers["Access-Control-Allow-Origin"] = ALLOWED_FRONTEND_ORIGIN
        return response, 500


@app.route("/api/assistant/chat/messages", methods=["GET", "OPTIONS", "DELETE"])
def api_assistant_chat_messages():
    if request.method == "OPTIONS":
        response = jsonify({"ok": True})
        response.headers["Access-Control-Allow-Origin"] = ALLOWED_FRONTEND_ORIGIN
        response.headers["Access-Control-Allow-Headers"] = "Content-Type"
        response.headers["Access-Control-Allow-Methods"] = "GET, DELETE, OPTIONS"
        return response

    try:
        project_id = str(request.args.get("projectId", "")).strip()
        user_uid = str(request.args.get("userUid", "")).strip()

        if not project_id:
            response = jsonify({"error": "projectId is required"})
            response.headers["Access-Control-Allow-Origin"] = ALLOWED_FRONTEND_ORIGIN
            return response, 400

        if not user_uid:
            response = jsonify({"error": "userUid is required"})
            response.headers["Access-Control-Allow-Origin"] = ALLOWED_FRONTEND_ORIGIN
            return response, 400

        if request.method == "GET":
            messages = assistant_chat_service.list_messages(project_id, user_uid)
            response = jsonify({"messages": messages})
            response.headers["Access-Control-Allow-Origin"] = ALLOWED_FRONTEND_ORIGIN
            return response

        deleted_count = assistant_chat_service.clear_conversation(project_id, user_uid)
        response = jsonify({"deleted": deleted_count})
        response.headers["Access-Control-Allow-Origin"] = ALLOWED_FRONTEND_ORIGIN
        return response
    except Exception as e:
        app.logger.exception("Error in /api/assistant/chat/messages")
        response = jsonify({"error": str(e)})
        response.headers["Access-Control-Allow-Origin"] = ALLOWED_FRONTEND_ORIGIN
        return response, 500


@app.route("/api/token", methods=["GET"])
def api_token():
    """
    Check that APS auth works.
    """
    try:
        token = get_aps_token()
        return jsonify(
            {
                "message": "APS token retrieved successfully",
                "token_type": token.get("token_type"),
                "expires_in": token.get("expires_in"),
            }
        )
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/oss/setup", methods=["POST"])
def api_oss_setup():
    """
    Create the OSS bucket (if needed).
    """
    try:
        result = create_bucket_if_needed()
        return jsonify(
            {
                "message": "Bucket created or already exists",
                "status": result["status"],
                "aps_bucket_key": APS_BUCKET_KEY,
                "raw": result["data"],
            }
        )
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/oss/upload-sample", methods=["POST"])
def api_upload_sample():
    """
    Upload the local DWG example to the bucket.
    """
    try:
        sample_path = os.path.join(BASE_DIR, "samples", "sample.dwg")
        if not os.path.exists(sample_path):
            return jsonify({"error": f"Sample file not found at {sample_path}"}), 400

        result = upload_file_signed_s3(sample_path, "sample.dwg")
        return jsonify(
            {
                "message": "sample.dwg uploaded successfully",
                "aps_bucket_key": APS_BUCKET_KEY,
                "result": result,
            }
        )
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/oss/download-sample", methods=["GET"])
def api_download_sample():
    """
    Generate a signed S3 download URL for sample.dwg
    """
    try:
        signed = get_signed_s3_download_url("sample.dwg", minutes_expiration=10)
        return jsonify(
            {
                "message": "Signed download URL generated",
                "object_name": "sample.dwg",
                "signed": signed,
            }
        )
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/oss/sample-urn", methods=["GET"])
def api_sample_urn():
    """
    Return objectId and base64 URN for sample.dwg
    """
    try:
        details = get_object_details("sample.dwg")
        object_id = details.get("objectId")
        if not object_id:
            return jsonify({"error": "objectId not found in details", "details": details}), 500

        urn_encoded = to_base64_urn(object_id)
        return jsonify({
            "object_name": "sample.dwg",
            "objectId": object_id,
            "urnEncoded": urn_encoded,
            "details": details
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500



@app.route("/api/viewer/translate-sample", methods=["POST"])
def api_translate_sample():
    """
    Start Model Derivative translation for sample.dwg
    """
    try:
        details = get_object_details("sample.dwg")
        object_id = details.get("objectId")
        urn_encoded = to_base64_urn(object_id)

        result = translate_to_viewer(urn_encoded)

        return jsonify({
            "message": "Translation job submitted",
            "urnEncoded": urn_encoded,
            "result": result
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/viewer/manifest-sample", methods=["GET"])
def api_manifest_sample():
    """
    Check translation status for sample.dwg
    """
    try:
        details = get_object_details("sample.dwg")
        object_id = details.get("objectId")
        urn_encoded = to_base64_urn(object_id)

        manifest = get_manifest(urn_encoded)
        return jsonify({
            "message": "Manifest retrieved",
            "urnEncoded": urn_encoded,
            "status": manifest.get("status"),
            "manifest": manifest
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/viewer/token", methods=["GET"])
def api_viewer_token():
    try:
        token = get_viewer_token()
        return jsonify({
            "access_token": token.get("access_token"),
            "expires_in": token.get("expires_in"),
            "token_type": token.get("token_type"),
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/viewer")
def viewer_page():
    return app.send_static_file("viewer.html")


if __name__ == "__main__":
    debug_mode = (os.getenv("FLASK_DEBUG") or "false").strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }
    app.run(debug=debug_mode)