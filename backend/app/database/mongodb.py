import logging
from datetime import datetime, timezone
from typing import Dict, List, Optional

from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

from app.config import settings
from app.models.chat import ChatMessageRecord
from app.models.document import DocumentMetadata

logger = logging.getLogger(__name__)


class MongoDBManager:
    """Async MongoDB client with graceful in-memory fallback if MongoDB is unavailable locally."""

    def __init__(self):
        self.client: Optional[AsyncIOMotorClient] = None
        self.db: Optional[AsyncIOMotorDatabase] = None
        self.connected: bool = False
        # In-memory fallback stores used only when MongoDB cannot be reached
        self._mem_documents: Dict[str, dict] = {}
        self._mem_messages: List[dict] = []
        self._mem_users: Dict[str, dict] = {}

    async def connect(self) -> None:
        try:
            self.client = AsyncIOMotorClient(
                settings.MONGODB_URI,
                serverSelectionTimeoutMS=3000,
            )
            await self.client.admin.command("ping")
            self.db = self.client[settings.DATABASE_NAME]
            await self.db.documents.create_index("document_id", unique=True)
            await self.db.documents.create_index([("user_id", 1), ("uploaded_at", -1)])
            await self.db.chat_history.create_index([("document_id", 1), ("created_at", 1)])
            await self.db.user_sessions.create_index("user_id", unique=True)
            self.connected = True
            logger.info("Connected to MongoDB database: %s", settings.DATABASE_NAME)
        except Exception as exc:
            self.connected = False
            logger.warning(
                "Could not connect to MongoDB (%s). Using in-memory fallback for this session: %s",
                settings.MONGODB_URI,
                exc,
            )

    async def disconnect(self) -> None:
        if self.client is not None:
            self.client.close()
            self.client = None
            self.connected = False

    async def save_document(self, doc: DocumentMetadata) -> None:
        data = doc.model_dump()
        if self.connected and self.db is not None:
            await self.db.documents.replace_one(
                {"document_id": doc.document_id},
                data,
                upsert=True,
            )
        else:
            self._mem_documents[doc.document_id] = data

    async def get_document(self, document_id: str) -> Optional[DocumentMetadata]:
        if self.connected and self.db is not None:
            doc = await self.db.documents.find_one({"document_id": document_id}, {"_id": 0})
            return DocumentMetadata(**doc) if doc else None
        raw = self._mem_documents.get(document_id)
        return DocumentMetadata(**raw) if raw else None

    async def list_documents(self, user_id: str = "default_user", limit: int = 20) -> List[DocumentMetadata]:
        if self.connected and self.db is not None:
            cursor = (
                self.db.documents.find({"user_id": user_id}, {"_id": 0})
                .sort("uploaded_at", -1)
                .limit(limit)
            )
            docs = await cursor.to_list(length=limit)
            return [DocumentMetadata(**d) for d in docs]
        docs = [d for d in self._mem_documents.values() if d.get("user_id") == user_id]
        docs.sort(key=lambda d: d["uploaded_at"], reverse=True)
        return [DocumentMetadata(**d) for d in docs[:limit]]

    async def delete_document(self, document_id: str, user_id: Optional[str] = None) -> int:
        query = {"document_id": document_id}
        if user_id:
            query["user_id"] = user_id
        if self.connected and self.db is not None:
            res = await self.db.documents.delete_one(query)
            return res.deleted_count
        existing = self._mem_documents.get(document_id)
        if existing and (not user_id or existing.get("user_id") == user_id):
            del self._mem_documents[document_id]
            return 1
        return 0

    async def save_chat_message(self, record: ChatMessageRecord) -> None:
        data = record.model_dump()
        if self.connected and self.db is not None:
            await self.db.chat_history.insert_one(data)
        else:
            self._mem_messages.append(data)

    async def get_chat_history(
        self,
        document_id: Optional[str] = None,
        conversation_id: Optional[str] = None,
        user_id: Optional[str] = None,
        limit: int = 100,
    ) -> List[ChatMessageRecord]:
        query: dict = {}
        if conversation_id:
            query["conversation_id"] = conversation_id
        if document_id:
            query["document_id"] = document_id
        if user_id and not conversation_id:
            query["user_id"] = user_id

        if self.connected and self.db is not None:
            cursor = self.db.chat_history.find(query, {"_id": 0}).sort("created_at", 1).limit(limit)
            items = await cursor.to_list(length=limit)
            return [ChatMessageRecord(**item) for item in items]

        items = [
            m
            for m in self._mem_messages
            if (not conversation_id or m.get("conversation_id") == conversation_id)
            and (not document_id or m.get("document_id") == document_id)
            and (not user_id or conversation_id or m.get("user_id") == user_id)
        ]
        items.sort(key=lambda m: m["created_at"])
        return [ChatMessageRecord(**m) for m in items[:limit]]

    async def clear_chat_history(
        self,
        conversation_id: Optional[str] = None,
        document_id: Optional[str] = None,
    ) -> int:
        if not conversation_id and not document_id:
            return 0
        query: dict = {}
        if conversation_id:
            query["conversation_id"] = conversation_id
        if document_id:
            query["document_id"] = document_id

        if self.connected and self.db is not None:
            res = await self.db.chat_history.delete_many(query)
            return int(res.deleted_count)

        before = len(self._mem_messages)
        self._mem_messages = [
            m
            for m in self._mem_messages
            if not (
                (not conversation_id or m.get("conversation_id") == conversation_id)
                and (not document_id or m.get("document_id") == document_id)
            )
        ]
        return before - len(self._mem_messages)

    async def set_user_language(self, user_id: str, language: str) -> None:
        payload = {
            "user_id": user_id,
            "preferred_language": language,
            "updated_at": datetime.now(timezone.utc),
        }
        if self.connected and self.db is not None:
            await self.db.user_sessions.replace_one({"user_id": user_id}, payload, upsert=True)
        else:
            self._mem_users[user_id] = payload


db_manager = MongoDBManager()
