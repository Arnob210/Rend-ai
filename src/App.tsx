/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI } from '@google/genai';
import { 
  Send, 
  Plus, 
  MessageSquare, 
  User, 
  Bot, 
  Menu, 
  X, 
  Trash2, 
  Settings,
  ChevronRight,
  Sparkles
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import { cn } from './lib/utils';
import { Message, ChatSession } from './types';

const INITIAL_MESSAGE = "How can I help you today?";

export default function App() {
  const [sessions, setSessions] = useState<ChatSession[]>(() => {
    const saved = localStorage.getItem('chat_sessions');
    return saved ? JSON.parse(saved) : [];
  });
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const currentSession = sessions.find(s => s.id === currentSessionId);
  const messages = currentSession?.messages || [];

  useEffect(() => {
    localStorage.setItem('chat_sessions', JSON.stringify(sessions));
  }, [sessions]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const createNewSession = () => {
    const newSession: ChatSession = {
      id: Date.now().toString(),
      title: 'New Chat',
      messages: [],
      createdAt: Date.now(),
    };
    setSessions(prev => [newSession, ...prev]);
    setCurrentSessionId(newSession.id);
    setIsSidebarOpen(window.innerWidth > 768);
  };

  const deleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSessions(prev => prev.filter(s => s.id !== id));
    if (currentSessionId === id) {
      setCurrentSessionId(null);
    }
  };

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    let sessionId = currentSessionId;
    if (!sessionId) {
      const newSession: ChatSession = {
        id: Date.now().toString(),
        title: input.slice(0, 30) + (input.length > 30 ? '...' : ''),
        messages: [],
        createdAt: Date.now(),
      };
      setSessions(prev => [newSession, ...prev]);
      setCurrentSessionId(newSession.id);
      sessionId = newSession.id;
    }

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      timestamp: Date.now(),
    };

    setSessions(prev => prev.map(s => 
      s.id === sessionId 
        ? { 
            ...s, 
            messages: [...s.messages, userMessage],
            title: s.messages.length === 0 ? input.slice(0, 30) + (input.length > 30 ? '...' : '') : s.title
          } 
        : s
    ));

    setInput('');
    setIsLoading(true);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const model = "gemini-3-flash-preview";
      
      const chat = ai.chats.create({
        model,
        config: {
          systemInstruction: "You are a helpful, creative, and clever AI assistant. Provide clear, concise, and accurate responses. Use markdown for formatting when appropriate.",
        },
      });

      // Prepare history for the model
      const history = messages.map(m => ({
        role: m.role,
        parts: [{ text: m.content }]
      }));

      // We need to send the message stream
      const result = await ai.models.generateContentStream({
        model,
        contents: [
          ...history,
          { role: 'user', parts: [{ text: input }] }
        ]
      });

      let fullResponse = '';
      const aiMessageId = (Date.now() + 1).toString();

      // Add empty AI message first
      setSessions(prev => prev.map(s => 
        s.id === sessionId 
          ? { 
              ...s, 
              messages: [...s.messages, { id: aiMessageId, role: 'model', content: '', timestamp: Date.now() }] 
            } 
          : s
      ));

      for await (const chunk of result) {
        const text = chunk.text;
        if (text) {
          fullResponse += text;
          setSessions(prev => prev.map(s => 
            s.id === sessionId 
              ? { 
                  ...s, 
                  messages: s.messages.map(m => m.id === aiMessageId ? { ...m, content: fullResponse } : m) 
                } 
              : s
          ));
        }
      }
    } catch (error) {
      console.error('Error calling Gemini:', error);
      const errorMessage: Message = {
        id: Date.now().toString(),
        role: 'model',
        content: "Sorry, I encountered an error. Please try again.",
        timestamp: Date.now(),
      };
      setSessions(prev => prev.map(s => 
        s.id === sessionId ? { ...s, messages: [...s.messages, errorMessage] } : s
      ));
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex h-screen w-full bg-[#212121] text-[#ececec] overflow-hidden">
      {/* Sidebar Overlay for Mobile */}
      <AnimatePresence>
        {!isSidebarOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(true)}
            className="fixed inset-0 bg-black/50 z-20 md:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <motion.aside
        initial={false}
        animate={{ 
          width: isSidebarOpen ? 260 : 0,
          x: isSidebarOpen ? 0 : -260
        }}
        className="bg-[#171717] h-full flex-shrink-0 z-30 relative overflow-hidden flex flex-col"
      >
        <div className="p-3 flex flex-col h-full">
          <button
            onClick={createNewSession}
            className="flex items-center gap-3 px-3 py-3 rounded-lg border border-[#4f4f4f] hover:bg-[#2f2f2f] transition-colors mb-4 text-sm font-medium"
          >
            <Plus size={16} />
            New Chat
          </button>

          <div className="flex-1 overflow-y-auto space-y-1 custom-scrollbar">
            {sessions.map(session => (
              <button
                key={session.id}
                onClick={() => setCurrentSessionId(session.id)}
                className={cn(
                  "w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm transition-colors group relative",
                  currentSessionId === session.id ? "bg-[#2f2f2f]" : "hover:bg-[#2f2f2f]"
                )}
              >
                <MessageSquare size={16} className="text-[#b4b4b4]" />
                <span className="truncate flex-1 text-left">{session.title}</span>
                <Trash2 
                  size={14} 
                  className="opacity-0 group-hover:opacity-100 text-[#b4b4b4] hover:text-red-400 transition-all"
                  onClick={(e) => deleteSession(session.id, e)}
                />
              </button>
            ))}
          </div>

          <div className="mt-auto pt-4 border-t border-[#2f2f2f] space-y-1">
            <button className="w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm hover:bg-[#2f2f2f] transition-colors">
              <Settings size={16} />
              Settings
            </button>
            <div className="flex items-center gap-3 px-3 py-3 text-sm">
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-purple-500 to-blue-500 flex items-center justify-center text-xs font-bold">
                AS
              </div>
              <div className="flex-1 truncate">
                <p className="font-medium truncate">User Account</p>
                <p className="text-xs text-[#b4b4b4] truncate">Free Plan</p>
              </div>
            </div>
          </div>
        </div>
      </motion.aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col relative h-full min-w-0">
        {/* Header */}
        <header className="h-14 flex items-center px-4 border-b border-[#2f2f2f] md:border-none absolute top-0 left-0 right-0 z-10 bg-[#212121]/80 backdrop-blur-md">
          <button 
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className="p-2 hover:bg-[#2f2f2f] rounded-lg transition-colors"
          >
            {isSidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="ml-4 font-semibold text-lg flex items-center gap-2">
            Gemini <span className="text-[#b4b4b4] font-normal text-sm">3 Flash</span>
          </div>
        </header>

        {/* Chat Area */}
        <div className="flex-1 overflow-y-auto pt-20 pb-32 custom-scrollbar">
          <div className="max-w-3xl mx-auto px-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center mt-20 text-center">
                <div className="w-16 h-16 bg-[#2f2f2f] rounded-2xl flex items-center justify-center mb-6">
                  <Sparkles size={32} className="text-purple-400" />
                </div>
                <h1 className="text-3xl font-bold mb-2">How can I help you today?</h1>
                <p className="text-[#b4b4b4] max-w-md">
                  I'm your Gemini-powered assistant. Ask me anything from writing code to planning a trip.
                </p>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-12 w-full max-w-2xl">
                  {[
                    "Explain quantum computing in simple terms",
                    "Write a Python script to scrape a website",
                    "Plan a 3-day itinerary for Tokyo",
                    "Help me write a professional email"
                  ].map((suggestion, i) => (
                    <button 
                      key={i}
                      onClick={() => {
                        setInput(suggestion);
                        inputRef.current?.focus();
                      }}
                      className="p-4 rounded-xl border border-[#2f2f2f] hover:bg-[#2f2f2f] transition-all text-left text-sm group"
                    >
                      <p className="font-medium mb-1">{suggestion}</p>
                      <p className="text-[#b4b4b4] text-xs group-hover:text-[#ececec]">Click to try this prompt</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-8">
                {messages.map((message) => (
                  <div 
                    key={message.id} 
                    className={cn(
                      "flex gap-4 group",
                      message.role === 'user' ? "justify-end" : "justify-start"
                    )}
                  >
                    {message.role === 'model' && (
                      <div className="w-8 h-8 rounded-full bg-[#10a37f] flex-shrink-0 flex items-center justify-center">
                        <Bot size={18} className="text-white" />
                      </div>
                    )}
                    
                    <div className={cn(
                      "max-w-[85%] rounded-2xl px-4 py-3",
                      message.role === 'user' 
                        ? "bg-[#2f2f2f] text-[#ececec]" 
                        : "bg-transparent text-[#ececec] border-none"
                    )}>
                      <div className="markdown-body">
                        <ReactMarkdown>{message.content}</ReactMarkdown>
                      </div>
                    </div>

                    {message.role === 'user' && (
                      <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-purple-500 to-blue-500 flex-shrink-0 flex items-center justify-center text-xs font-bold">
                        AS
                      </div>
                    )}
                  </div>
                ))}
                {isLoading && (
                  <div className="flex gap-4">
                    <div className="w-8 h-8 rounded-full bg-[#10a37f] flex-shrink-0 flex items-center justify-center animate-pulse">
                      <Bot size={18} className="text-white" />
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="w-1.5 h-1.5 bg-[#b4b4b4] rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                      <div className="w-1.5 h-1.5 bg-[#b4b4b4] rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                      <div className="w-1.5 h-1.5 bg-[#b4b4b4] rounded-full animate-bounce"></div>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </div>

        {/* Input Area */}
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-[#212121] via-[#212121] to-transparent pt-10 pb-6">
          <div className="max-w-3xl mx-auto px-4">
            <div className="relative flex items-end gap-2 bg-[#2f2f2f] rounded-2xl p-2 border border-[#4f4f4f] focus-within:border-[#6f6f6f] transition-all">
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Message Gemini..."
                className="flex-1 bg-transparent border-none focus:ring-0 resize-none py-3 px-3 max-h-60 text-[#ececec] placeholder-[#b4b4b4]"
                style={{ height: 'auto' }}
                onInput={(e) => {
                  const target = e.target as HTMLTextAreaElement;
                  target.style.height = 'auto';
                  target.style.height = `${target.scrollHeight}px`;
                }}
              />
              <button
                onClick={handleSend}
                disabled={!input.trim() || isLoading}
                className={cn(
                  "p-2 rounded-xl transition-all mb-1",
                  input.trim() && !isLoading 
                    ? "bg-white text-black hover:bg-[#ececec]" 
                    : "bg-[#4f4f4f] text-[#212121] cursor-not-allowed"
                )}
              >
                <Send size={18} />
              </button>
            </div>
            <p className="text-center text-[10px] text-[#b4b4b4] mt-3">
              Gemini can make mistakes. Check important info.
            </p>
          </div>
        </div>
      </main>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #4f4f4f;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #6f6f6f;
        }
      `}</style>
    </div>
  );
}
