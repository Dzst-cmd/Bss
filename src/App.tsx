/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { GoogleGenAI, Type } from "@google/genai";
import { motion, AnimatePresence } from "motion/react";
import { 
  Search, ChefHat, Clock, Flame, Users, UtensilsCrossed, 
  ArrowRight, Loader2, Globe, Star, PlayCircle, X
} from "lucide-react";
import { ChefAssistant } from "./components/ChefAssistant";

interface Recipe {
  name: string;
  description: string;
  prepTime: string;
  cookTime: string;
  servings: number;
  difficulty: "سهل" | "متوسط" | "صعب";
  ingredients: string[];
  steps: string[];
  origin: string;
  tags: string[];
  youtubeVideoIds: string[];
}

interface RecipeSuggestion {
  name: string;
  description: string;
}

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export default function App() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [recipeSuggestions, setRecipeSuggestions] = useState<RecipeSuggestion[] | null>(null);
  const [ingredientsList, setIngredientsList] = useState<string[]>([]);
  const [searchMode, setSearchMode] = useState<"query" | "ingredients">("query");
  const [ingredientInput, setIngredientInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"ingredients" | "steps" | "details">("ingredients");
  const [workingVideos, setWorkingVideos] = useState<string[]>([]);
  const [activeVideo, setActiveVideo] = useState<string | null>(null);
  const [isValidatingVideos, setIsValidatingVideos] = useState(false);

  const searchRecipe = async (e?: React.FormEvent, overrideQuery?: string) => {
    if (e) e.preventDefault();
    const currentQuery = overrideQuery || query;
    if (!currentQuery.trim()) return;

    if (overrideQuery) setQuery(overrideQuery);

    setLoading(true);
    setRecipe(null);
    setError(null);
    setActiveTab("ingredients");
    setWorkingVideos([]);
    setActiveVideo(null);
    setIsValidatingVideos(false);

    try {
      const prompt = `أنت شيف خبير. اكتب وصفة تفصيلية لـ "${currentQuery}".
هام جداً لجلب الفيديوهات:
1. استخدم أداة البحث (Google Search) للبحث نصياً عن: "وصفة ${query} site:youtube.com" أو "طريقة عمل ${query} youtube".
2. استخرج الروابط الحقيقية لفيديوهات يوتيوب من نتائج البحث.
3. استخرج مُعرِّف الفيديو (Video ID - 11 حرفاً) بدقة تامة من الروابط.
4. وفر عدد كبير جداً من الفيديوهات (بين 6 إلى 10 فيديوهات) لتوفير خيارات متعددة للمستخدم.
5. تأكد 100% أن المعرفات حقيقية لتجنب خطأ تشغيل الفيديو.
6. ضع المعرفات في مصفوفة youtubeVideoIds.`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING, description: "اسم الطبق" },
              description: { type: Type.STRING, description: "وصف موجز للطبق" },
              prepTime: { type: Type.STRING, description: "وقت التحضير" },
              cookTime: { type: Type.STRING, description: "وقت الطهي" },
              servings: { type: Type.INTEGER, description: "عدد الأشخاص" },
              difficulty: { type: Type.STRING, enum: ["سهل", "متوسط", "صعب"] },
              ingredients: { 
                type: Type.ARRAY, 
                items: { type: Type.STRING },
              },
              steps: { 
                type: Type.ARRAY, 
                items: { type: Type.STRING },
              },
              origin: { type: Type.STRING },
              tags: { 
                type: Type.ARRAY, 
                items: { type: Type.STRING },
              },
              youtubeVideoIds: { 
                type: Type.ARRAY, 
                items: { type: Type.STRING },
                description: "مصفوفة تحتوي على 2-5 معرفات فيديو يوتيوب تعليمية حقيقية للوصفة بالعربية" 
              }
            },
            required: ["name", "description", "prepTime", "cookTime", "servings", "difficulty", "ingredients", "steps", "origin", "tags", "youtubeVideoIds"]
          }
        }
      });

      const resText = response.text;
      if (resText) {
        setRecipe(JSON.parse(resText));
      }
    } catch (err) {
      console.error(err);
      setError("عذراً، حدث خطأ أثناء جلب الوصفة. يرجى المحاولة مرة أخرى.");
    } finally {
      setLoading(false);
    }
  };

  const findRecipesByIngredients = async () => {
    if (ingredientsList.length === 0) return;
    
    setLoading(true);
    setError(null);
    setRecipeSuggestions(null);
    setRecipe(null);

    try {
      const prompt = `أنا لدي المكونات التالية: ${ingredientsList.join("، ")}. 
      اقترح لي 5 وصفات طبخ عالمية متنوعة يمكنني عملها باستخدام هذه المكونات كعناصر أساسية، أو تتطلب إضافات بسيطة متوفرة في أي مطبخ.
      لكل وصفة، أعطني اسمها ووصفاً قصيراً جداً.`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    description: { type: Type.STRING }
                  },
                  required: ["name", "description"]
                }
              }
            },
            required: ["suggestions"]
          }
        }
      });

      const resText = response.text;
      if (resText) {
        setRecipeSuggestions(JSON.parse(resText).suggestions);
      }
    } catch (err) {
      console.error(err);
      setError("عذراً، لم نتمكن من إيجاد مقترحات. يرجى تجربة مكونات أخرى.");
    } finally {
      setLoading(false);
    }
  };

  const addIngredient = (e: React.FormEvent) => {
    e.preventDefault();
    if (ingredientInput.trim() && !ingredientsList.includes(ingredientInput.trim())) {
      setIngredientsList(prev => [...prev, ingredientInput.trim()]);
      setIngredientInput("");
    }
  };

  const removeIngredient = (ing: string) => {
    setIngredientsList(prev => prev.filter(i => i !== ing));
  };

  const getYouTubeId = (str: string) => {
    if (!str || str.toLowerCase() === 'none') return null;
    const match = str.match(/(?:v=|\/)([0-9A-Za-z_-]{11}).*/);
    return match ? match[1] : (str.length === 11 ? str : null);
  };

  useEffect(() => {
    let isMounted = true;
    if (recipe?.youtubeVideoIds && recipe.youtubeVideoIds.length > 0) {
      setIsValidatingVideos(true);
      const validateVideos = async () => {
        const valid: string[] = [];
        const checks = recipe.youtubeVideoIds.map(id => {
          const cleanId = getYouTubeId(id);
          if (!cleanId || cleanId === 'dQw4w9WgXcQ') return Promise.resolve();
          return new Promise<void>((resolve) => {
            const img = new window.Image();
            img.onload = () => {
              // Thumbnail width > 120 means it's a real valid video thumbnail, not the standard 404 gray placeholder
              if (img.width > 120) valid.push(cleanId);
              resolve();
            };
            img.onerror = () => resolve();
            img.src = `https://img.youtube.com/vi/${cleanId}/mqdefault.jpg`;
          });
        });
        await Promise.all(checks);
        if (isMounted) {
          setWorkingVideos(valid);
          if (valid.length > 0) setActiveVideo(valid[0]);
          setIsValidatingVideos(false);
        }
      };
      validateVideos();
    } else {
      setIsValidatingVideos(false);
    }
    return () => { isMounted = false; };
  }, [recipe]);

  return (
    <div className="min-h-screen bg-slate-100 flex justify-center font-sans" dir="rtl">
      {/* Mobile-style App Container */}
      <div className="w-full max-w-lg bg-brand-paper min-h-screen shadow-2xl relative flex flex-col overflow-x-hidden border-x border-slate-200">
        
        {/* Header (Sticky) */}
        <div className="bg-white px-5 pt-6 pb-4 shadow-sm z-20 sticky top-0 rounded-b-3xl">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-brand-primary rounded-full flex items-center justify-center text-white shrink-0 shadow-md">
                <ChefHat size={28} />
              </div>
              <div>
                <h1 className="font-serif text-2xl font-bold text-brand-primary tracking-tight">مطبخ العالم</h1>
                <p className="text-xs text-slate-500 font-medium mt-0.5">شيف و مساعد ذكي في جيبك</p>
              </div>
            </div>
            
            <div className="flex bg-slate-100 p-1 rounded-xl">
               <button 
                 onClick={() => { setSearchMode("query"); setRecipeSuggestions(null); }}
                 className={`p-2 rounded-lg transition-all ${searchMode === 'query' ? 'bg-white text-brand-primary shadow-sm' : 'text-slate-400'}`}
                 title="بحث عن وصفة"
               >
                 <Search size={18} />
               </button>
               <button 
                 onClick={() => { setSearchMode("ingredients"); setRecipeSuggestions(null); }}
                 className={`p-2 rounded-lg transition-all ${searchMode === 'ingredients' ? 'bg-white text-brand-primary shadow-sm' : 'text-slate-400'}`}
                 title="بحث بالمكونات"
               >
                 <UtensilsCrossed size={18} />
               </button>
            </div>
          </div>

          {searchMode === 'query' ? (
            <form onSubmit={searchRecipe} className="relative group">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="وش حاب تطبخ؟ (مثال: كبسة، باستا)"
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3.5 pr-12 text-sm font-medium focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10 transition-all shadow-inner"
              />
              <Search className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-brand-primary transition-colors" size={20} />
              <button
                type="submit"
                disabled={loading || !query.trim()}
                className="absolute left-2 top-1/2 -translate-y-1/2 bg-brand-primary text-white p-2 rounded-xl disabled:opacity-50"
              >
                {loading ? <Loader2 size={18} className="animate-spin" /> : <ArrowRight size={18} className="rtl:-scale-x-100" />}
              </button>
            </form>
          ) : (
            <div className="space-y-3">
              <form onSubmit={addIngredient} className="relative group">
                <input
                  type="text"
                  value={ingredientInput}
                  onChange={(e) => setIngredientInput(e.target.value)}
                  placeholder="أضف مكوناً.. (مثال: دجاج، أرز)"
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3 text-sm font-medium focus:outline-none focus:border-brand-primary"
                />
                <button
                  type="submit"
                  disabled={!ingredientInput.trim()}
                  className="absolute left-2 top-1/2 -translate-y-1/2 bg-brand-accent text-white px-3 py-1.5 rounded-xl text-xs font-bold disabled:opacity-50"
                >
                  إضافة
                </button>
              </form>
              
              <div className="flex flex-wrap gap-2 min-h-[32px]">
                {ingredientsList.map(ing => (
                  <motion.span 
                    layout
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    key={ing} 
                    className="bg-brand-primary/10 text-brand-primary border border-brand-primary/20 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 group hover:bg-brand-primary hover:text-white transition-all cursor-default"
                  >
                    {ing}
                    <button onClick={() => removeIngredient(ing)} className="hover:text-red-300">
                      <X size={14} />
                    </button>
                  </motion.span>
                ))}
              </div>

              <button
                onClick={findRecipesByIngredients}
                disabled={loading || ingredientsList.length === 0}
                className="w-full bg-brand-primary text-white py-3 rounded-2xl font-bold text-sm shadow-md disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {loading ? <Loader2 size={18} className="animate-spin" /> : <ChefHat size={18} />}
                إيجاد وصفات مناسبة للعشاء
              </button>
            </div>
          )}
        </div>

        {/* Content Area */}
        <div className="flex-1 flex flex-col">
          <AnimatePresence mode="wait">
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="m-5 bg-red-50 text-red-600 p-4 rounded-xl text-center border border-red-100 text-sm font-medium"
              >
                {error}
              </motion.div>
            )}

            {loading ? (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex-1 flex flex-col items-center justify-center py-20 gap-4"
              >
                <div className="relative animate-pulse flex flex-col items-center">
                  <ChefHat className="text-brand-primary" size={64} />
                  <p className="text-brand-primary font-serif italic text-xl mt-4 font-bold text-center px-6">
                    {searchMode === 'ingredients' ? 'نبتكر وصفات من مكوناتك...' : 'جاري إعداد وصفتك بذكاء...'}
                  </p>
                  <p className="text-slate-400 text-sm mt-2">نبحث عن أفضل النتائج لك</p>
                </div>
              </motion.div>
            ) : recipeSuggestions ? (
              <motion.div
                key="suggestions"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex-1 p-5 pb-24"
              >
                 <div className="flex items-center gap-3 mb-6">
                    <div className="p-2 bg-brand-accent/10 rounded-xl text-brand-accent">
                      <Star size={20} />
                    </div>
                    <div>
                      <h3 className="text-xl font-serif font-black text-brand-primary">وصفات مقترحة</h3>
                      <p className="text-xs text-slate-500 font-medium">بناءً على المكونات التي لديك</p>
                    </div>
                 </div>
                 
                 <div className="space-y-4">
                    {recipeSuggestions.map((suggestion, i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.1 }}
                        onClick={() => {
                          setSearchMode('query');
                          searchRecipe(undefined, suggestion.name);
                        }}
                        className="bg-white p-5 rounded-3xl shadow-sm border border-slate-100 flex items-center gap-4 group cursor-pointer hover:border-brand-primary/30 transition-all hover:bg-brand-paper"
                      >
                         <div className="w-12 h-12 bg-slate-50 rounded-2xl flex items-center justify-center text-brand-primary group-hover:bg-brand-primary group-hover:text-white transition-colors shrink-0">
                           <UtensilsCrossed size={20} />
                         </div>
                         <div className="flex-1">
                           <h4 className="font-bold text-slate-800">{suggestion.name}</h4>
                           <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">{suggestion.description}</p>
                         </div>
                         <ArrowRight size={18} className="text-slate-300 group-hover:text-brand-primary transition-colors" />
                      </motion.div>
                    ))}
                 </div>
              </motion.div>
            ) : recipe ? (
              <motion.div
                key="recipe"
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex-1 flex flex-col pb-24"
              >
                {/* Embedded YouTube Videos Layout */}
                <div className="w-full bg-slate-900 shadow-md flex flex-col">
                  <div className="w-full aspect-video bg-black relative z-10 transition-all">
                    {activeVideo ? (
                      <iframe
                        src={`https://www.youtube.com/embed/${activeVideo}?autoplay=0&rel=0`}
                        title="YouTube video player"
                        className="absolute inset-0 w-full h-full border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                      ></iframe>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-white/70 bg-slate-900 px-6 text-center">
                        <PlayCircle size={48} className="mb-3 opacity-50 text-white" />
                        <p className="font-bold mb-2">{isValidatingVideos ? "جاري التحقق من الفيديوهات..." : "لا توجد فيديوهات صالحة"}</p>
                        <p className="text-sm opacity-70 mb-4">{isValidatingVideos ? "لحظات قليلة" : "جميع المقاطع إما محذوفة أو محمية"}</p>
                        {!isValidatingVideos && (
                          <a 
                            href={`https://www.youtube.com/results?search_query=طريقة+عمل+${encodeURIComponent(recipe.name)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="bg-red-600 hover:bg-red-700 text-white px-5 py-2.5 rounded-xl text-sm font-bold transition-colors flex items-center gap-2 mt-2"
                          >
                            <PlayCircle size={18} />
                            البحث يدوياً في يوتيوب
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  <AnimatePresence>
                    {workingVideos.length > 1 && (
                      <motion.div 
                        initial={{ opacity: 0, height: 0 }} 
                        animate={{ opacity: 1, height: 'auto' }} 
                        className="bg-slate-900 p-3 pt-2"
                      >
                        <p className="text-white/70 text-[11px] font-bold mb-2.5">خيارات إضافية (اختر فيديو):</p>
                        <div className="flex gap-2.5 overflow-x-auto snap-x scrollbar-hide pb-1 touch-pan-x">
                          {workingVideos.map((vid) => (
                            <button 
                              key={vid}
                              onClick={() => setActiveVideo(vid)}
                              className={`relative shrink-0 w-[120px] aspect-video rounded-lg overflow-hidden border-2 transition-all ${activeVideo === vid ? 'border-brand-primary opacity-100 scale-100' : 'border-transparent opacity-50 hover:opacity-100 scale-95'}`}
                            >
                              <img src={`https://img.youtube.com/vi/${vid}/mqdefault.jpg`} alt="Thumbnail" className="w-full h-full object-cover" />
                              <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                                 <PlayCircle size={24} className="text-white drop-shadow-md shadow-black" />
                              </div>
                            </button>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Recipe Header & Stats */}
                <div className="bg-white px-5 pt-6 pb-5 rounded-b-3xl shadow-sm z-0">
                  <div className="flex items-center gap-2 text-brand-accent mb-2">
                    <Globe size={16} />
                    <span className="text-xs font-bold">{recipe.origin}</span>
                  </div>
                  <h2 className="text-3xl font-serif font-black text-brand-primary mb-3 leading-tight">{recipe.name}</h2>
                  <p className="text-sm text-slate-600 leading-relaxed mb-5">{recipe.description}</p>
                  
                  {/* Horizontal Scrollable Stats */}
                  <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide snap-x">
                    <div className="snap-start shrink-0 flex items-center gap-2 bg-brand-paper px-4 py-2.5 rounded-2xl border border-brand-primary/5">
                      <Clock size={16} className="text-brand-accent" />
                      <div className="flex flex-col">
                        <span className="text-[10px] text-slate-500 font-bold uppercase">التحضير</span>
                        <span className="text-xs font-bold text-slate-800">{recipe.prepTime}</span>
                      </div>
                    </div>
                    <div className="snap-start shrink-0 flex items-center gap-2 bg-brand-paper px-4 py-2.5 rounded-2xl border border-brand-primary/5">
                      <Flame size={16} className="text-brand-accent" />
                      <div className="flex flex-col">
                        <span className="text-[10px] text-slate-500 font-bold uppercase">الطهي</span>
                        <span className="text-xs font-bold text-slate-800">{recipe.cookTime}</span>
                      </div>
                    </div>
                    <div className="snap-start shrink-0 flex items-center gap-2 bg-brand-paper px-4 py-2.5 rounded-2xl border border-brand-primary/5">
                      <Users size={16} className="text-brand-accent" />
                      <div className="flex flex-col">
                        <span className="text-[10px] text-slate-500 font-bold uppercase">الأشخاص</span>
                        <span className="text-xs font-bold text-slate-800">{recipe.servings}</span>
                      </div>
                    </div>
                     <div className="snap-start shrink-0 flex items-center gap-2 bg-brand-paper px-4 py-2.5 rounded-2xl border border-brand-primary/5">
                      <Star size={16} className="text-brand-accent" />
                      <div className="flex flex-col">
                        <span className="text-[10px] text-slate-500 font-bold uppercase">الصعوبة</span>
                        <span className="text-xs font-bold text-slate-800">{recipe.difficulty}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Segmented Tabs Navigation */}
                <div className="bg-slate-200/50 p-1.5 flex mx-5 mt-6 rounded-2xl relative z-10">
                  {([
                    { id: 'ingredients', label: 'المقادير' },
                    { id: 'steps', label: 'الخطوات' },
                    { id: 'details', label: 'تفاصيل' }
                  ] as const).map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex-1 py-2.5 text-sm font-bold rounded-xl transition-all duration-300 ${activeTab === tab.id ? 'bg-white text-brand-primary shadow-sm' : 'bg-transparent text-slate-500 hover:text-slate-700'}`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Tab Content */}
                <div className="bg-white mx-5 mt-4 px-5 pt-6 pb-8 rounded-3xl min-h-[40vh] shadow-sm border border-slate-100">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeTab}
                      initial={{ opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -10 }}
                      transition={{ duration: 0.2 }}
                    >
                      {activeTab === 'ingredients' && (
                        <ul className="space-y-3">
                          {recipe.ingredients.map((ing, i) => (
                            <li key={i} className="flex items-center gap-4 p-3 bg-slate-50 hover:bg-brand-paper transition-colors rounded-xl border border-slate-100">
                              <input type="checkbox" className="w-5 h-5 rounded border-2 border-brand-primary/30 text-brand-primary accent-brand-primary transition-all cursor-pointer" />
                              <span className="text-sm text-slate-700 font-semibold">{ing}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {activeTab === 'steps' && (
                        <div className="space-y-5 relative before:absolute before:inset-y-0 before:right-[1.15rem] before:w-px before:bg-brand-primary/20">
                          {recipe.steps.map((step, i) => (
                            <div key={i} className="flex gap-5 relative group z-10">
                              <span className="shrink-0 w-10 h-10 rounded-full bg-white border-2 border-brand-primary text-brand-primary flex items-center justify-center font-bold text-sm shadow-sm group-hover:bg-brand-primary group-hover:text-white transition-colors">
                                {i + 1}
                              </span>
                              <p className="text-sm text-slate-700 leading-relaxed pt-2 font-medium">{step}</p>
                            </div>
                          ))}
                        </div>
                      )}

                      {activeTab === 'details' && (
                        <div className="space-y-6">
                           <div>
                              <h4 className="text-xs uppercase text-slate-500 font-bold mb-3 tracking-widest">التصنيفات</h4>
                              <div className="flex flex-wrap gap-2">
                                {recipe.tags.map((tag, i) => (
                                  <span key={i} className="bg-slate-100 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold">
                                    #{tag}
                                  </span>
                                ))}
                              </div>
                           </div>
                           <div className="p-5 bg-brand-primary text-white rounded-2xl flex flex-col items-center justify-center text-center gap-3">
                             <UtensilsCrossed size={32} className="opacity-80" />
                             <p className="font-serif italic">بالهناء والشفاء! هل تحتاج مساعدة أثناء الطبخ؟ استعن بالشيف الذكي عبر الزر العائم في الأسفل.</p>
                           </div>
                        </div>
                      )}
                    </motion.div>
                  </AnimatePresence>
                </div>
              </motion.div>
            ) : (
               /* Empty State Suggestions */
              <div className="flex-1 p-5 pb-24">
                 <h3 className="text-lg font-serif font-bold text-slate-800 mb-4 block">اكتشف وصفات شائعة</h3>
                 <div className="grid grid-cols-2 gap-4">
                  {[
                    { name: "باستا بالريحان", img: "Basil Pasta" },
                    { name: "كبسة لحم", img: "Kabsa Dish" },
                    { name: "فطائر تركية", img: "Turkish Pie" },
                    { name: "سلطة الكينوا", img: "Fresh Quinoa" }
                  ].map((item, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: i * 0.1 }}
                      onClick={() => searchRecipe(undefined, item.name)}
                      className="bg-white rounded-2xl overflow-hidden shadow-sm group cursor-pointer border border-slate-100"
                    >
                      <div className="aspect-square relative overflow-hidden">
                        <img src={`https://picsum.photos/seed/${encodeURIComponent(item.img)}/400/400`} alt={item.name} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" referrerPolicy="no-referrer" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                        <h4 className="absolute bottom-3 right-3 left-3 text-white font-bold text-sm leading-tight">{item.name}</h4>
                      </div>
                    </motion.div>
                  ))}
                 </div>
              </div>
            )}
          </AnimatePresence>
        </div>

        {/* Floating Assistant Button triggers Assistant from within */}
        <ChefAssistant currentRecipe={recipe} />
      </div>
    </div>
  );
}
