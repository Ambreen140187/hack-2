from datetime import datetime
from typing import Optional
from sqlmodel import Field, SQLModel
from uuid import UUID, uuid4


class ConversationBase(SQLModel):
    """Base model for conversations"""
    user_id: str = Field(index=True)
    title: Optional[str] = Field(default=None, max_length=255)


class Conversation(ConversationBase, table=True):
    """Conversation model with auto-generated ID"""
    id: int = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)


class MessageBase(SQLModel):
    """Base model for messages"""
    conversation_id: int = Field(foreign_key="conversation.id", index=True)
    role: str = Field(max_length=20)  # 'user' or 'assistant'
    content: str
    user_id: str = Field(index=True)


class Message(MessageBase, table=True):
    """Message model with auto-generated ID"""
    id: int = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=datetime.utcnow)