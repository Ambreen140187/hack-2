'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import ChatModal from './ChatModal';
import { Sparkles } from 'lucide-react';

export default function FloatingChatButton() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleButtonClick = () => {
    if (user) {
      // Open modal for authenticated users
      setIsModalOpen(true);
    } else {
      // Navigate to sign-in for unauthenticated users
      router.push('/auth/sign-in');
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
  };

  // Show the button for all users (authenticated or not)
  if (loading) {
    return null; // Still hide during loading state
  }

  return (
    <>
      <button
        onClick={handleButtonClick}
        className="fixed bottom-6 right-6 z-50 w-16 h-16 rounded-full bg-gradient-to-r from-primary to-purple-600 text-white flex items-center justify-center shadow-lg hover:shadow-xl transition-all duration-300 hover:scale-110 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 animate-float animate-pulse-agent"
        aria-label="Open AI Productivity Agent"
      >
        <Sparkles className="w-6 h-6" />
      </button>

      {/* Chat Modal */}
      {user && (
        <ChatModal
          isOpen={isModalOpen}
          onClose={closeModal}
        />
      )}
    </>
  );
}