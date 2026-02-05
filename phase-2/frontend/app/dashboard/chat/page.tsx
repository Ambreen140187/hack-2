"use client";

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { apiClient } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/card';
import { Body } from '@/components/ui/Typography';
import { Spinner } from '@/components/ui/spinner';
import { EmptyState } from '@/components/ui/EmptyState';

interface Message {
  id: number;
  conversation_id: number;
  role: string;
  content: string;
  user_id: string;
  created_at: string;
}

interface Conversation {
  id: number;
  user_id: string;
  title: string | null;
  created_at: string;
  updated_at: string;
}

export default function ChatPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<number | null>(null);
  const [newConversationTitle, setNewConversationTitle] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load conversations when user is available
  useEffect(() => {
    if (user && !authLoading) {
      loadConversations();
    }
  }, [user, authLoading]);

  // Scroll to bottom of messages
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const loadConversations = async () => {
    if (!user) return;

    try {
      const response = await apiClient.get(`/chat/${user.id}/conversations`);
      setConversations(response.data);
    } catch (error) {
      console.error('Failed to load conversations:', error);
    }
  };

  const loadMessages = async (conversationId: number) => {
    if (!user) return;

    try {
      const response = await apiClient.get(`/chat/${user.id}/conversations/${conversationId}/messages`);
      setMessages(response.data);
      setSelectedConversation(conversationId);
    } catch (error) {
      console.error('Failed to load messages:', error);
    }
  };

  const createNewConversation = async () => {
    // Just set the state to start a new conversation
    setMessages([]);
    setSelectedConversation(null);
    setNewConversationTitle('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!inputValue.trim() || isLoading || !user) return;

    const userMessage: Message = {
      id: Date.now(),
      conversation_id: selectedConversation || 0,
      role: 'user',
      content: inputValue,
      user_id: user.id,
      created_at: new Date().toISOString(),
    };

    // Add user message to UI immediately
    setMessages(prev => [...prev, userMessage]);
    setInputValue('');
    setIsLoading(true);

    try {
      const response = await apiClient.post(`/chat/${user.id}`, {
        message: inputValue,
        conversation_id: selectedConversation || undefined,
      });

      const aiMessage: Message = {
        id: Date.now() + 1,
        conversation_id: response.data.conversation_id,
        role: 'assistant',
        content: response.data.response,
        user_id: user.id,
        created_at: new Date().toISOString(),
      };

      // Update messages with AI response
      setMessages(prev => [...prev, aiMessage]);

      // If this was a new conversation, update the conversation list
      if (!selectedConversation) {
        const newConversation: Conversation = {
          id: response.data.conversation_id,
          user_id: user.id,
          title: inputValue.substring(0, 50),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };

        setConversations(prev => [newConversation, ...prev]);
        setSelectedConversation(response.data.conversation_id);
      }
    } catch (error) {
      console.error('Failed to send message:', error);
      // Add error message to UI
      const errorMessage: Message = {
        id: Date.now() + 1,
        conversation_id: selectedConversation || 0,
        role: 'assistant',
        content: 'Sorry, I encountered an error processing your request.',
        user_id: user.id,
        created_at: new Date().toISOString(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  if (authLoading) {
    return (
      <div className="flex justify-center items-center h-full">
        <Spinner />
      </div>
    );
  }

  if (!user) {
    router.push('/auth/sign-in');
    return null;
  }

  return (
    <div className="flex h-screen bg-gray-50 dark:bg-gray-900">
      {/* Sidebar */}
      <div className="w-64 bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 flex flex-col">
        <div className="p-4">
          <Button
            onClick={createNewConversation}
            className="w-full"
          >
            + New Chat
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="px-2">
            {conversations.map((conv) => (
              <button
                key={conv.id}
                className={`w-full text-left p-3 rounded-lg mb-1 ${
                  selectedConversation === conv.id
                    ? 'bg-blue-100 dark:bg-blue-900'
                    : 'hover:bg-gray-100 dark:hover:bg-gray-700'
                }`}
                onClick={() => loadMessages(conv.id)}
              >
                <div className="font-medium truncate">
                  {conv.title || 'Untitled Conversation'}
                </div>
                <div className="text-xs text-gray-500 dark:text-gray-400">
                  {new Date(conv.created_at).toLocaleDateString()}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col">
        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center">
              <EmptyState
                title="No conversation yet"
                description="Start a conversation by sending a message below"
                action={
                  <Button onClick={createNewConversation}>
                    Start New Chat
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="space-y-4">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-3xl rounded-lg p-4 ${
                      msg.role === 'user'
                        ? 'bg-blue-500 text-white'
                        : 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200'
                    }`}
                  >
                    <Body>{msg.content}</Body>
                    <div className="text-xs opacity-70 mt-1">
                      {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                </div>
              ))}
              {isLoading && (
                <div className="flex justify-start">
                  <div className="max-w-3xl rounded-lg p-4 bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200">
                    <div className="flex items-center">
                      <Spinner size="sm" />
                      <span className="ml-2">Thinking...</span>
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input Area */}
        <div className="border-t border-gray-200 dark:border-gray-700 p-4 bg-white dark:bg-gray-800">
          <form onSubmit={handleSubmit} className="flex gap-2">
            <Input
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Type your message..."
              disabled={isLoading}
              className="flex-1"
            />
            <Button type="submit" disabled={isLoading || !inputValue.trim()}>
              {isLoading ? 'Sending...' : 'Send'}
            </Button>
          </form>
          <div className="text-xs text-gray-500 dark:text-gray-400 mt-2 text-center">
            AI Assistant can help you manage your tasks. Try saying "Add task Buy groceries"
          </div>
        </div>
      </div>
    </div>
  );
}