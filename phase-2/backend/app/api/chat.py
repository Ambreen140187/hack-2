from datetime import datetime
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlmodel import Session, select
from ..models.conversation import Conversation, Message
from ..models.user import User
from ..api.deps import get_current_user, SessionDep
from pydantic import BaseModel


router = APIRouter(prefix="/chat", tags=["chat"])


class ChatRequest(BaseModel):
    message: str
    conversation_id: Optional[int] = None


class ChatResponse(BaseModel):
    conversation_id: int
    response: str
    tool_calls: List[Dict[str, Any]] = []


class MessageResponse(BaseModel):
    id: int
    conversation_id: int
    role: str
    content: str
    user_id: str
    created_at: datetime


class ConversationResponse(BaseModel):
    id: int
    user_id: str
    title: Optional[str]
    created_at: datetime
    updated_at: datetime


@router.post("/{user_id}", response_model=ChatResponse)
async def chat(
    user_id: str,
    request: ChatRequest,
    session: SessionDep,
    current_user: User = Depends(get_current_user)
):
    """
    Send a message and get AI response
    Creates a new conversation if conversation_id is not provided
    """
    # Verify the user_id matches the current authenticated user
    if current_user.id != user_id:
        raise HTTPException(status_code=403, detail="Not authorized to access this conversation")

    # Get or create conversation
    conversation = None
    if request.conversation_id:
        conversation = session.exec(
            select(Conversation).where(
                Conversation.id == request.conversation_id,
                Conversation.user_id == user_id
            )
        ).first()
        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found")
    else:
        # Create new conversation
        conversation = Conversation(user_id=user_id, title=request.message[:50])
        session.add(conversation)
        session.commit()
        session.refresh(conversation)

    # Save user message
    user_message = Message(
        conversation_id=conversation.id,
        role="user",
        content=request.message,
        user_id=user_id
    )
    session.add(user_message)
    session.commit()

    # Here we would integrate with an AI model
    # For now, we'll simulate a response
    ai_response = await process_chat_message(request.message, user_id, session)

    # Save AI response
    ai_message = Message(
        conversation_id=conversation.id,
        role="assistant",
        content=ai_response,
        user_id=user_id
    )
    session.add(ai_message)
    session.commit()

    return ChatResponse(
        conversation_id=conversation.id,
        response=ai_response,
        tool_calls=[]
    )


async def process_chat_message(message: str, user_id: str, session: Session) -> str:
    """
    Process the chat message and return an AI response
    This function would typically connect to an AI model
    For now, we'll implement basic rule-based responses and task management tools
    """
    # Check if the message contains a task-related command
    lower_msg = message.lower()

    if "add task" in lower_msg or "create task" in lower_msg:
        # Extract task title and description
        import re
        # Look for patterns like "add task 'title' description" or "create task title: description"
        title_match = re.search(r"'([^']*)'|\"([^\"]*)\"|add task ([^:]+)|create task ([^:]+)", message)
        title = ""
        description = ""

        if title_match:
            groups = title_match.groups()
            title = next((g for g in groups if g is not None), "").strip()

        # If no title found, use the whole message as title
        if not title:
            title = message.replace("add task", "").replace("create task", "").strip()

        # Look for description after a colon
        desc_match = re.search(r":\s*(.+)", message)
        if desc_match:
            description = desc_match.group(1).strip()

        # Simulate calling add_task tool
        task_response = await simulate_add_task_tool(user_id, title, description)
        return f"I've created the task for you: {task_response['title']} (ID: {task_response['task_id']})"

    elif "list tasks" in lower_msg or "show tasks" in lower_msg:
        # Simulate calling list_tasks tool
        tasks = await simulate_list_tasks_tool(user_id, session)
        if tasks:
            task_list = "\n".join([f"- {task['title']}" for task in tasks])
            return f"Here are your tasks:\n{task_list}"
        else:
            return "You don't have any tasks yet."

    elif "hello" in lower_msg or "hi" in lower_msg:
        return "Hello! I'm your AI assistant. You can ask me to manage your tasks, or just chat with me!"

    elif "help" in lower_msg:
        return "I can help you manage your tasks! Try saying:\n- 'Add task Buy groceries'\n- 'List tasks'\n- 'Show tasks'"

    else:
        # Default AI response
        return f"I received your message: '{message}'. I'm an AI assistant that can help you manage your tasks. Try saying 'add task' followed by what you want to do."


async def simulate_add_task_tool(user_id: str, title: str, description: str = "") -> Dict[str, Any]:
    """
    Simulate the add_task MCP tool
    In a real implementation, this would call an actual MCP tool
    """
    # This is a simulation - in reality, this would call an external MCP service
    import random
    return {
        "task_id": random.randint(1, 1000),
        "status": "created",
        "title": title,
        "description": description
    }


async def simulate_list_tasks_tool(user_id: str, session: Session) -> List[Dict[str, Any]]:
    """
    Simulate listing tasks for the user
    """
    # This would typically fetch from the actual task database
    # For simulation, we'll return some mock data
    from ..models.task import Task
    statement = select(Task).where(Task.user_id == user_id)
    tasks = session.exec(statement).all()

    return [{"id": task.id, "title": task.title, "completed": task.completed} for task in tasks]


@router.get("/{user_id}/conversations", response_model=List[ConversationResponse])
async def list_conversations(
    user_id: str,
    session: SessionDep,
    current_user: User = Depends(get_current_user)
):
    """List all conversations for the user"""
    if current_user.id != user_id:
        raise HTTPException(status_code=403, detail="Not authorized to access this conversation")

    conversations = session.exec(
        select(Conversation)
        .where(Conversation.user_id == user_id)
        .order_by(Conversation.updated_at.desc())
    ).all()

    return [
        ConversationResponse(
            id=conv.id,
            user_id=conv.user_id,
            title=conv.title,
            created_at=conv.created_at,
            updated_at=conv.updated_at
        ) for conv in conversations
    ]


@router.get("/{user_id}/conversations/{conversation_id}/messages", response_model=List[MessageResponse])
async def list_messages(
    user_id: str,
    conversation_id: int,
    session: SessionDep,
    current_user: User = Depends(get_current_user)
):
    """List all messages in a conversation"""
    if current_user.id != user_id:
        raise HTTPException(status_code=403, detail="Not authorized to access this conversation")

    # Verify conversation belongs to user
    conversation = session.exec(
        select(Conversation).where(
            Conversation.id == conversation_id,
            Conversation.user_id == user_id
        )
    ).first()

    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")

    messages = session.exec(
        select(Message)
        .where(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.asc())
    ).all()

    return [
        MessageResponse(
            id=msg.id,
            conversation_id=msg.conversation_id,
            role=msg.role,
            content=msg.content,
            user_id=msg.user_id,
            created_at=msg.created_at
        ) for msg in messages
    ]