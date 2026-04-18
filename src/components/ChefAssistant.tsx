import React, { useState, useEffect, useRef } from "react";
import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";
import { motion, AnimatePresence } from "motion/react";
import { 
  MessageSquare, 
  X, 
  Send, 
  Image as ImageIcon, 
  Video, 
  Mic, 
  MicOff, 
  Loader2,
  ChefHat,
  Camera,
  StopCircle,
  Minimize2
} from "lucide-react";

export interface ChefAssistantProps {
  currentRecipe?: any | null;
}

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

interface ChatMessage {
  id: string;
  role: "user" | "model" | "system";
  text?: string;
  image?: string; // base64 data url
}

export function ChefAssistant({ currentRecipe }: ChefAssistantProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLiveMode, setIsLiveMode] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([{
    id: '1', role: 'model', text: 'أهلاً بك! أنا الشيف الذكي. اسألني عن أي وصفة أو شاركني صورة لثلاجتك لأقترح لك طبخة، أو استخدم المساعد اللحظي (فيديو) للطبخ معي خطوة بخطوة!'
  }]);
  
  const [inputText, setInputText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    // Setup Speech Recognition
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = true;
      recognitionRef.current.lang = 'ar-SA';
      
      recognitionRef.current.onresult = (event: any) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          transcript += event.results[i][0].transcript;
        }
        // Only set text if it's the final result or manage it gracefully to avoid repeats, but for simplicity:
        if (event.results[0].isFinal) {
           setInputText(transcript);
        } else {
           setInputText(transcript);
        }
      };

      recognitionRef.current.onerror = (event: any) => {
        console.error("Speech recognition error:", event.error);
        setIsRecording(false);
        if (event.error === 'network') {
          // Provide visual feedback for network error in speech API
          setInputText("عذراً، خدمة التعرف على الصوت غير متاحة في المتصفح حالياً بسبب قيود الشبكة (Network Error). يرجى الكتابة يدوياً.");
        }
      };

      recognitionRef.current.onend = () => {
        setIsRecording(false);
      };
    }
  }, []);

  const toggleRecording = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
    } else {
      if (!recognitionRef.current) {
        alert("خاصية الإدخال الصوتي غير مدعومة في متصفحك أو تم حظرها.");
        return;
      }
      setInputText('');
      try {
        recognitionRef.current.start();
        setIsRecording(true);
      } catch (err) {
        console.error("Failed to start speech recognition:", err);
      }
    }
  };

  // Live Mode Refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isLiveActive, setIsLiveActive] = useState(false);
  const sessionRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const playbackContextRef = useRef<AudioContext | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isOpen]);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setSelectedImage(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const sendMessage = async () => {
    if (!inputText.trim() && !selectedImage) return;

    const newMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: inputText,
      image: selectedImage || undefined
    };

    setMessages(prev => [...prev, newMsg]);
    setInputText("");
    setSelectedImage(null);
    setIsLoading(true);

    try {
      const contents = [...messages.slice(1), newMsg]
        .filter(m => m.role !== 'system') // Filter out system messages from LLM payload
        .map(m => {
        const parts: any[] = [];
        if (m.text) parts.push({ text: m.text });
        if (m.image) {
          const base64 = m.image.split(',')[1];
          const mimeType = m.image.substring(m.image.indexOf(':') + 1, m.image.indexOf(';'));
          parts.push({ inlineData: { data: base64, mimeType } });
        }
        return { role: m.role, parts };
      });

      const response = await ai.models.generateContent({
        model: "gemini-3.1-pro-preview",
        contents: contents,
        config: {
          systemInstruction: `أنت شيف خبير جداً ومحترف. 
          مهمتك مساعدة المستخدم في كل ما يخص الطبخ، استخراج الوصفات من الإنترنت بدون أي أخطاء، وتقديم نصائح طهي احترافية.
          استخدم اللغة العربية الفصحى أو لهجة قريبة للقلب وبسيطة.
          يمكن للمستخدم إرسال صورة لثلاجته لتقترح عليه وجبات، أو مكونات يسأل عنها، أو وصفة يطلب تفاصيلها.
          ${currentRecipe ? `\n\n[ملاحظة هامة]: المستخدم يتصفح حالياً وصفة "${currentRecipe.name}". في حال سأل عن مقاديرها أو الاستعاضة عن مكون، اعتمد على معلوماتها الحالية المكونات: ${currentRecipe.ingredients?.join('، ')}` : ''}`,
          tools: [{ googleSearch: {} }]
        }
      });

      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: 'model',
        text: response.text
      }]);
    } catch (err) {
      console.error(err);
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: 'model',
        text: 'عذراً، واجهت مشكلة في التفكير. هل يمكنك المحاولة مرة أخرى؟'
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const startLiveMode = async () => {
    setIsLiveMode(true);
    setIsLiveActive(true);

    try {
      // 1. Setup Audio Playback
      const PlaybackCtx = window.AudioContext || (window as any).webkitAudioContext;
      playbackContextRef.current = new PlaybackCtx({ sampleRate: 24000 });
      if (playbackContextRef.current.state === 'suspended') {
        playbackContextRef.current.resume();
      }
      nextPlayTimeRef.current = playbackContextRef.current.currentTime;

      // 2. Setup Mic and Camera
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: { facingMode: 'user' } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }

      // 3. Connect to Gemini Live
      const sessionPromise = ai.live.connect({
        model: "gemini-3.1-flash-live-preview",
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Aoede" } } // Aoede has a nice female/friendly tone, but any is fine. Maybe "Kore" or "Puck".
          },
          systemInstruction: `أنت شيف محترف متواجد الآن مع المستخدم في المطبخ عبر مكالمة فيديو مباشرة.
          المستخدم يشاركك فيديو للطبخ وربما يطلب مساعدتك. 
          تحدث باللغة العربية، كن دافئاً، ولاحظ أفعال المستخدم في الفيديو وقم بتوجيهه إذا لزم الأمر، أو أجب على أسئلته فوراً.`
        },
        callbacks: {
          onopen: () => {
             // Audio Input setup
             const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
             audioContextRef.current = new AudioCtx({ sampleRate: 16000 });
             const source = audioContextRef.current.createMediaStreamSource(stream);
             const processor = audioContextRef.current.createScriptProcessor(4096, 1, 1);
             processorRef.current = processor;
             source.connect(processor);
             
             // Setup Gain Node to prevent echo (sending audio to server but not playing locally)
             const noEchoGain = audioContextRef.current.createGain();
             noEchoGain.gain.value = 0;
             processor.connect(noEchoGain);
             noEchoGain.connect(audioContextRef.current.destination);

             processor.onaudioprocess = (e) => {
               const inputData = e.inputBuffer.getChannelData(0);
               const pcm16 = new Int16Array(inputData.length);
               for (let i = 0; i < inputData.length; i++) {
                 let s = Math.max(-1, Math.min(1, inputData[i]));
                 pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
               }
               const buffer = new Uint8Array(pcm16.buffer);
               let binary = '';
               for (let i = 0; i < buffer.byteLength; i++) {
                 binary += String.fromCharCode(buffer[i]);
               }
               const base64 = btoa(binary);
               
               sessionPromise.then(session => {
                  session.sendRealtimeInput({
                    audio: { data: base64, mimeType: 'audio/pcm;rate=16000' }
                  });
               });
             };

             // Video Input setup (Send frames every 1.5s)
             const sendVideoFrame = () => {
                if (!canvasRef.current || !videoRef.current || !isLiveActive) return;
                const canvas = canvasRef.current;
                const video = videoRef.current;
                
                // Reduce size for API efficiency
                canvas.width = Math.min(640, video.videoWidth);
                canvas.height = Math.min(480, video.videoHeight);
                const ctx = canvas.getContext('2d');
                if (ctx) {
                  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                  const base64 = canvas.toDataURL('image/jpeg', 0.5).split(',')[1];
                  
                  if (base64) {
                    sessionPromise.then(session => {
                      session.sendRealtimeInput({
                        video: { data: base64, mimeType: 'image/jpeg' }
                      });
                    });
                  }
                }
                if (isLiveActive) {
                  setTimeout(sendVideoFrame, 1500); 
                }
             };
             setTimeout(sendVideoFrame, 1000);
          },
          onmessage: async (message: LiveServerMessage) => {
            const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (base64Audio && playbackContextRef.current) {
              const ctx = playbackContextRef.current;
              const binary = atob(base64Audio);
              const buffer = new ArrayBuffer(binary.length);
              const view = new Uint8Array(buffer);
              for (let i = 0; i < binary.length; i++) {
                view[i] = binary.charCodeAt(i);
              }
              const int16Array = new Int16Array(buffer);
              const float32Array = new Float32Array(int16Array.length);
              for (let i = 0; i < int16Array.length; i++) {
                float32Array[i] = int16Array[i] / 32768.0;
              }
              const audioBuffer = ctx.createBuffer(1, float32Array.length, 24000);
              audioBuffer.getChannelData(0).set(float32Array);
              
              const source = ctx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(ctx.destination);
              
              if (nextPlayTimeRef.current < ctx.currentTime) {
                nextPlayTimeRef.current = ctx.currentTime;
              }
              source.start(nextPlayTimeRef.current);
              nextPlayTimeRef.current += audioBuffer.duration;
            }

            if (message.serverContent?.interrupted && playbackContextRef.current) {
              // Quick reset
              playbackContextRef.current.close();
              const PlaybackCtx = window.AudioContext || (window as any).webkitAudioContext;
              playbackContextRef.current = new PlaybackCtx({ sampleRate: 24000 });
              nextPlayTimeRef.current = playbackContextRef.current.currentTime;
            }
          },
          onerror: (err) => console.error("Live API Error:", err),
        }
      });
      sessionRef.current = sessionPromise;

    } catch (err) {
      console.error("Live mode start failed", err);
      alert("تعذر تشغيل الكاميرا/الميكروفون. تأكد من منح الصلاحيات للمتصفح.");
      stopLiveMode();
    }
  };

  const stopLiveMode = () => {
    setIsLiveActive(false);
    setIsLiveMode(false);
    
    if (processorRef.current && audioContextRef.current) {
      processorRef.current.disconnect();
      audioContextRef.current.close();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    if (playbackContextRef.current) {
      playbackContextRef.current.close();
    }
    if (sessionRef.current) {
      sessionRef.current.then((s: any) => s.close());
    }
  };

  useEffect(() => {
    return () => {
       stopLiveMode();
    };
  }, []);

  const renderFormattedText = (text: string) => {
    return text.split('\n').map((line, i) => (
      <React.Fragment key={i}>
        <span dangerouslySetInnerHTML={{ __html: line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\*(.*?)\*/g, '<em>$1</em>') }} />
        {i !== text.split('\n').length - 1 && <br />}
      </React.Fragment>
    ));
  };

  return (
    <>
      {/* Floating Action Button */}
      <motion.button
        className="fixed bottom-6 right-6 w-16 h-16 bg-brand-primary text-white rounded-full shadow-2xl flex items-center justify-center z-50 hover:bg-brand-primary/90 transition-colors border-4 border-white"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsOpen(true)}
      >
        <ChefHat size={32} />
      </motion.button>

      {/* Chat / Live Overlay */}
      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 50, scale: 0.9 }}
            className="fixed bottom-0 right-0 md:bottom-6 md:right-6 w-full h-[90dvh] md:w-[400px] md:h-[600px] max-w-[100vw] bg-white md:rounded-3xl rounded-t-3xl shadow-[0_-10px_40px_-5px_rgba(0,0,0,0.15)] z-50 flex flex-col overflow-hidden md:border border-brand-primary/10 dir-rtl"
            dir="rtl"
          >
            {/* Header */}
            <div className="bg-brand-primary text-white px-6 py-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <ChefHat size={24} />
                <div>
                  <h3 className="font-serif font-bold text-lg">الشيف الذكي</h3>
                  <p className="text-xs text-white/70">مساعدك في المطبخ</p>
                </div>
              </div>
              <button onClick={() => setIsOpen(false)} className="text-white/70 hover:text-white transition-colors">
                <X size={24} />
              </button>
            </div>

            {isLiveMode ? (
              /* Live Mode View */
              <div className="flex-1 flex flex-col bg-black relative">
                 <video 
                   ref={videoRef} 
                   autoPlay 
                   playsInline 
                   muted 
                   className="w-full h-full object-cover"
                 />
                 <canvas ref={canvasRef} className="hidden" />
                 
                 {/* Live overlay UI */}
                 <div className="absolute inset-x-0 top-6 flex justify-center">
                   <div className="bg-red-500/20 backdrop-blur-md border border-red-500/50 text-white px-4 py-1.5 rounded-full flex items-center gap-2 text-sm font-medium animate-pulse">
                     <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                     بث مباشر مع الشيف
                   </div>
                 </div>

                 <div className="absolute bottom-6 inset-x-0 flex justify-center gap-4">
                   <button 
                     onClick={stopLiveMode}
                     className="bg-red-500 hover:bg-red-600 text-white p-4 rounded-full shadow-lg transition-transform hover:scale-105"
                   >
                     <StopCircle size={28} />
                   </button>
                 </div>
              </div>
            ) : (
              /* Chat Mode View */
              <>
                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-brand-paper">
                  {messages.map(msg => (
                    <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : msg.role === 'system' ? 'justify-center' : 'justify-start'}`}>
                      <div className={`max-w-[85%] rounded-2xl p-4 ${
                        msg.role === 'user' 
                          ? 'bg-brand-primary text-white rounded-tl-none' 
                          : msg.role === 'system'
                          ? 'bg-orange-100 text-orange-800 border-orange-200 shadow-sm text-xs text-center'
                          : 'bg-white text-slate-800 rounded-tr-none shadow-sm border border-brand-primary/5'
                      }`}>
                        {msg.image && (
                          <img src={msg.image} alt="Uploaded" className="rounded-xl mb-3 max-h-48 object-cover w-full" />
                        )}
                        {msg.text && <p className="leading-relaxed arabic-text text-sm md:text-base break-words">{renderFormattedText(msg.text)}</p>}
                      </div>
                    </div>
                  ))}
                  {isLoading && (
                    <div className="flex justify-start">
                      <div className="bg-white rounded-2xl p-4 rounded-tr-none shadow-sm border border-brand-primary/5">
                        <Loader2 className="animate-spin text-brand-primary" size={20} />
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Input Area */}
                <div className="p-3 md:p-4 pb-8 md:pb-4 bg-white border-t border-brand-primary/5 flex flex-col gap-3 shrink-0">
                  {selectedImage && (
                    <div className="relative inline-block w-16 h-16">
                      <img src={selectedImage} alt="Preview" className="w-full h-full object-cover rounded-lg border" />
                      <button 
                        onClick={() => setSelectedImage(null)}
                        className="absolute -top-2 -right-2 bg-red-100 text-red-600 rounded-full p-0.5"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}
                  <div className="flex items-center gap-1.5 w-full">
                    <div className="flex bg-slate-50 border border-slate-100 rounded-2xl p-1 shrink-0">
                      <button 
                        onClick={() => fileInputRef.current?.click()}
                        className="text-brand-primary/60 hover:text-brand-primary p-2 transition-colors rounded-xl md:rounded-full hover:bg-white shadow-sm"
                      >
                        <ImageIcon size={20} />
                      </button>
                      <button
                        onClick={toggleRecording}
                        className={`p-2 transition-colors rounded-xl md:rounded-full shadow-sm ${isRecording ? 'text-red-500 bg-red-50 animate-pulse' : 'text-brand-primary/60 hover:text-brand-primary hover:bg-white'}`}
                      >
                        {isRecording ? <Mic size={20} /> : <MicOff size={20} />}
                      </button>
                    </div>

                    <input 
                      type="file" 
                      accept="image/*" 
                      className="hidden" 
                      ref={fileInputRef}
                      onChange={handleImageSelect}
                    />

                    <input
                      type="text"
                      value={inputText}
                      onChange={e => setInputText(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && sendMessage()}
                      placeholder="اسأل الشيف..."
                      className="flex-1 min-w-0 bg-slate-50 border border-slate-100 rounded-2xl px-4 py-3 text-sm focus:outline-none focus:border-brand-primary/50 focus:ring-2 focus:ring-brand-primary/10"
                    />

                    <button 
                      onClick={sendMessage}
                      disabled={!inputText.trim() && !selectedImage || isLoading}
                      className="bg-brand-primary text-white p-3 rounded-2xl hover:bg-brand-primary/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                    >
                      <Send size={20} className="rtl:-scale-x-100" />
                    </button>
                  </div>

                  <button 
                    onClick={startLiveMode}
                    className="w-full py-3 rounded-2xl bg-brand-accent/10 text-brand-accent font-bold flex items-center justify-center gap-2 hover:bg-brand-accent hover:text-white transition-all group border border-brand-accent/20"
                  >
                    <Video size={20} className="group-hover:animate-pulse" />
                    تفعيل كـاميرا المساعد اللحظي (فيديو)
                  </button>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
