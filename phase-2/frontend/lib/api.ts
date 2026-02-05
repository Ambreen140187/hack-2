import { Todo, CreateTodoRequest, UpdateTodoRequest } from './types';

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000').replace(/\/$/, '');
const NEON_API_BASE_URL = (process.env.NEXT_PUBLIC_NEON_API_URL || 'http://localhost:8000/api/v1').replace(/\/$/, '');

// Determine which API base URL to use
const getBaseUrl = (): string => {
  if (process.env.NEXT_PUBLIC_USE_NEON_API === 'true') {
    return NEON_API_BASE_URL;
  }
  return API_BASE_URL;
};

const BASE_URL = getBaseUrl();

// Base API client with JWT handling
class ApiClient {
  private baseUrl: string;

  constructor() {
    this.baseUrl = BASE_URL;
    console.log('API Client initialized with URL:', this.baseUrl);
  }

  // Get JWT token from storage
  private getToken(): string | null {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('token');
    }
    return null;
  }

  // Check if token is expired
  private isTokenExpired(token: string): boolean {
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      const currentTime = Math.floor(Date.now() / 1000);
      return payload.exp < currentTime;
    } catch (error) {
      console.error('Error checking token expiration:', error);
      return true;
    }
  }

  // Prepare headers with JWT token
  private getHeaders(): HeadersInit {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    };

    const token = this.getToken();
    if (token && !this.isTokenExpired(token)) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    return headers;
  }

  // Generic request method
  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    const config: RequestInit = {
      ...options,
      headers: {
        ...this.getHeaders(),
        ...options.headers,
      },
    };

    try {
      const response = await fetch(url, config);

      // Handle token expiration
      if (response.status === 401) {
        this.handleTokenExpiration();
        throw new Error('Authentication required');
      }

      // No Content (204) responses have no body
      if (response.status === 204) {
        return {} as unknown as T;
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `API request failed: ${response.status}`);
      }

      // Some responses may have empty bodies; guard against invalid JSON
      const text = await response.text();
      if (!text) return {} as unknown as T;
      return JSON.parse(text) as T;
    } catch (error) {
      console.error(`API request error for ${url}:`, error);
      throw error;
    }
  }

  // Handle token expiration
  private handleTokenExpiration(): void {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('token');
      localStorage.removeItem('user_name');
      window.location.href = '/auth/sign-in';
    }
  }

  // Auth methods
  async signIn(email: string, password: string): Promise<{ user: any; token: string }> {
    const response = await fetch(`${this.baseUrl}/api/auth/sign-in`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || errorData.message || 'Sign in failed');
    }

    const data = await response.json();

    // Store token and user name in localStorage
    if (typeof window !== 'undefined') {
      localStorage.setItem('token', data.token);
      if (data.user?.full_name) {
        localStorage.setItem('user_name', data.user.full_name);
      } else if (data.user?.name) {
        localStorage.setItem('user_name', data.user.name);
      }
    }

    return data;
  }

  async signUp(email: string, password: string, name: string): Promise<{ user: any; token: string }> {
    const response = await fetch(`${this.baseUrl}/api/auth/sign-up`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password, name }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || errorData.message || 'Sign up failed');
    }

    const data = await response.json();

    // Store token and user name in localStorage
    if (typeof window !== 'undefined') {
      localStorage.setItem('token', data.token);
      if (data.user?.full_name) {
        localStorage.setItem('user_name', data.user.full_name);
      } else if (data.user?.name) {
        localStorage.setItem('user_name', data.user.name);
      } else if (name) {
        localStorage.setItem('user_name', name);
      }
    }

    return data;
  }

  async signOut(): Promise<void> {
    // Remove token from localStorage
    if (typeof window !== 'undefined') {
      localStorage.removeItem('token');
      localStorage.removeItem('user_name');
    }

    // Call the backend logout endpoint if needed
    try {
      await this.request('/api/auth/logout', { method: 'POST' });
    } catch (error) {
      // Even if the backend call fails, we still clear the local token
      console.error('Sign out error:', error);
    }
  }

  // Todo methods
  async getTodos(): Promise<Todo[]> {
    const todos = await this.request<any[]>('/api/tasks/');
    return todos.map(this.mapTaskToTodo);
  }

  async createTodo(todoData: CreateTodoRequest): Promise<Todo> {
    const task = await this.request<any>('/api/tasks/', {
      method: 'POST',
      body: JSON.stringify(todoData),
    });
    return this.mapTaskToTodo(task);
  }

  async updateTodo(id: number, todoData: UpdateTodoRequest): Promise<Todo> {
    const task = await this.request<any>(`/api/tasks/${id}`, {
      method: 'PUT',
      body: JSON.stringify(todoData),
    });
    return this.mapTaskToTodo(task);
  }

  async deleteTodo(id: number): Promise<void> {
    await this.request(`/api/tasks/${id}`, {
      method: 'DELETE',
    });
  }

  async toggleTodoComplete(id: number, completed: boolean): Promise<Todo> {
    const task = await this.request<any>(`/api/tasks/${id}/complete`, {
      method: 'PATCH',
      body: JSON.stringify({ completed }),
    });
    return this.mapTaskToTodo(task);
  }

  private mapTaskToTodo(task: any): Todo {
    return {
      id: task.id,
      title: task.title,
      description: task.description,
      completed: task.completed,
      createdAt: task.created_at,
      updatedAt: task.updated_at,
      userId: task.user_id,
    };
  }

  // Chat methods
  async getConversations(userId: string): Promise<any[]> {
    return this.request<any[]>(`/api/chat/${userId}/conversations`);
  }

  async getMessages(userId: string, conversationId: number): Promise<any[]> {
    return this.request<any[]>(`/api/chat/${userId}/conversations/${conversationId}/messages`);
  }

  async sendMessage(userId: string, message: string, conversationId?: number): Promise<any> {
    const requestBody: any = { message };
    if (conversationId !== undefined) {
      requestBody.conversation_id = conversationId;
    }
    return this.request<any>(`/api/chat/${userId}`, {
      method: 'POST',
      body: JSON.stringify(requestBody),
    });
  }
}

// Create a singleton instance
export const apiClient = new ApiClient();

// Export individual methods for convenience
export const signIn = apiClient.signIn.bind(apiClient);
export const signUp = apiClient.signUp.bind(apiClient);
export const signOut = apiClient.signOut.bind(apiClient);
export const getTodos = apiClient.getTodos.bind(apiClient);
export const createTodo = apiClient.createTodo.bind(apiClient);
export const updateTodo = apiClient.updateTodo.bind(apiClient);
export const deleteTodo = apiClient.deleteTodo.bind(apiClient);
export const toggleTodoComplete = apiClient.toggleTodoComplete.bind(apiClient);
export const getConversations = apiClient.getConversations.bind(apiClient);
export const getMessages = apiClient.getMessages.bind(apiClient);
export const sendMessage = apiClient.sendMessage.bind(apiClient);
