'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import MainLayout from '@/components/MainLayout';
import { useRouter, useSearchParams } from 'next/navigation';

interface SearchModel {
  id: string;
  name: string;
  content: string;
}

export default function ModelsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [models, setModels] = useState<SearchModel[]>([]);
  const [selectedModel, setSelectedModel] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<{ query: string; count: number; resultId?: string } | null>(null);
  
  // CRUD состояния
  const [isCreating, setIsCreating] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [newModelName, setNewModelName] = useState('');
  const [editContent, setEditContent] = useState('');
  const [renameValue, setRenameValue] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const loadModels = useCallback(async () => {
    try {
      const res = await fetch('/api/models');
      const data = await res.json();
      setModels(data);
      
      // Обработка URL параметра id
      const modelId = searchParams.get('id');
      if (modelId && data.length > 0) {
        const model = data.find((m: SearchModel) => m.id === modelId || m.name === modelId || m.id.includes(modelId));
        if (model) {
          setSelectedModel(model.id);
          return;
        }
      }
      
      if (data.length > 0 && !selectedModel) {
        setSelectedModel(data[0].id);
      }
    } catch (error) {
      console.error('Load error:', error);
    } finally {
      setIsLoading(false);
    }
  }, [selectedModel, searchParams]);

  useEffect(() => {
    loadModels();
  }, [loadModels]);

  const selectedModelData = models.find((m) => m.id === selectedModel);

  // При выборе модели - выходим из режима редактирования
  useEffect(() => {
    if (selectedModelData) {
      setEditContent(selectedModelData.content);
      setIsEditing(false);
      setIsRenaming(false);
    }
  }, [selectedModel, selectedModelData]);

  // Фильтрация моделей по поиску
  const filteredModels = useMemo(() => {
    if (!searchText) return models;
    const lower = searchText.toLowerCase();
    return models.filter((m) => 
      m.name.toLowerCase().includes(lower) ||
      m.content.toLowerCase().includes(lower)
    );
  }, [models, searchText]);

  // Создание новой модели
  const handleCreate = async () => {
    if (!newModelName.trim()) return;
    setActionLoading(true);
    try {
      const res = await fetch('/api/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newModelName.trim(), content: '' }),
      });
      if (res.ok) {
        const newModel = await res.json();
        setModels((prev) => [...prev, newModel].sort((a, b) => a.name.localeCompare(b.name)));
        setSelectedModel(newModel.id);
        setIsCreating(false);
        setNewModelName('');
      }
    } catch (error) {
      console.error('Create error:', error);
    } finally {
      setActionLoading(false);
    }
  };

  // Сохранение контента модели
  const handleSaveContent = async () => {
    if (!selectedModel) return;
    setActionLoading(true);
    try {
      const res = await fetch('/api/models', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: selectedModel, content: editContent }),
      });
      if (res.ok) {
        setModels((prev) =>
          prev.map((m) => (m.id === selectedModel ? { ...m, content: editContent } : m))
        );
        setIsEditing(false);
      }
    } catch (error) {
      console.error('Save error:', error);
    } finally {
      setActionLoading(false);
    }
  };

  // Переименование модели
  const handleRename = async () => {
    if (!selectedModel || !renameValue.trim()) return;
    setActionLoading(true);
    try {
      const res = await fetch('/api/models', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: selectedModel, name: renameValue.trim() }),
      });
      if (res.ok) {
        const updated = await res.json();
        setModels((prev) =>
          prev.map((m) => (m.id === selectedModel ? { ...m, id: updated.id, name: updated.name } : m))
            .sort((a, b) => a.name.localeCompare(b.name))
        );
        setSelectedModel(updated.id);
        setIsRenaming(false);
        setRenameValue('');
      }
    } catch (error) {
      console.error('Rename error:', error);
    } finally {
      setActionLoading(false);
    }
  };

  // Удаление модели
  const handleDelete = async () => {
    if (!selectedModel) return;
    if (!confirm(`Удалить модель "${selectedModelData?.name}"?`)) return;
    
    setActionLoading(true);
    try {
      const res = await fetch(`/api/models?id=${encodeURIComponent(selectedModel)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setModels((prev) => prev.filter((m) => m.id !== selectedModel));
        setSelectedModel(models.length > 1 ? models.find((m) => m.id !== selectedModel)?.id || null : null);
      }
    } catch (error) {
      console.error('Delete error:', error);
    } finally {
      setActionLoading(false);
    }
  };

  // Синхронизация результатов с подкластером если модель привязана
  const syncToSubcluster = async (resultId: string, modelName: string) => {
    try {
      // Получаем конфиги подкластеров из localStorage
      const savedConfigs = localStorage.getItem('subclusterConfigs');
      if (!savedConfigs) return;
      
      const configs: { subclusterId: string; models: string[]; filters: string[] }[] = JSON.parse(savedConfigs);
      
      // Ищем подкластеры, к которым привязана эта модель
      const linkedSubclusters = configs.filter(c => 
        c.models && c.models.some(m => 
          m === modelName || 
          m === `${modelName}.txt` || 
          m.replace('.txt', '') === modelName.replace('.txt', '')
        )
      );
      
      if (linkedSubclusters.length === 0) {
        console.log('[syncToSubcluster] No linked subclusters found for model:', modelName);
        return;
      }
      
      console.log('[syncToSubcluster] Found linked subclusters:', linkedSubclusters);
      
      // Получаем данные кластеров
      const savedClusters = localStorage.getItem('clusterConfigs');
      const clusters: { id: string; name: string; types: { id: string; name: string }[] }[] = 
        savedClusters ? JSON.parse(savedClusters) : [];
      
      // Синхронизируем с каждым привязанным подкластером
      for (const subConfig of linkedSubclusters) {
        // Находим информацию о кластере и подкластере
        let clusterName = '';
        let subclusterName = subConfig.subclusterId;
        let clusterId = '';
        
        for (const cluster of clusters) {
          const subcluster = cluster.types?.find(t => t.id === subConfig.subclusterId);
          if (subcluster) {
            clusterId = cluster.id;
            clusterName = cluster.name;
            subclusterName = subcluster.name;
            break;
          }
        }
        
        console.log('[syncToSubcluster] Syncing to:', { 
          subclusterId: subConfig.subclusterId, 
          subclusterName,
          clusterName 
        });
        
        const syncResponse = await fetch('/api/sync-to-subcluster', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            resultId,
            subclusterId: subConfig.subclusterId,
            subclusterName,
            clusterId,
            clusterName,
            models: subConfig.models,
            filters: subConfig.filters,
          }),
        });
        
        if (syncResponse.ok) {
          const syncData = await syncResponse.json();
          console.log('[syncToSubcluster] Synced successfully:', syncData);
        } else {
          console.error('[syncToSubcluster] Sync failed:', await syncResponse.text());
        }
      }
    } catch (error) {
      console.error('[syncToSubcluster] Error:', error);
    }
  };

  // Запуск поиска по модели
  const handleRunSearch = async () => {
    if (!selectedModelData) return;
    
    setIsSearching(true);
    setSearchResults(null);
    
    try {
      const response = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          query: selectedModelData.content,
          modelName: selectedModelData.name,
        }),
      });
      
      if (response.ok) {
        const data = await response.json();
        setSearchResults({
          query: selectedModelData.content,
          count: data.count || 0,
          resultId: data.resultId,
        });
        
        // Автоматически синхронизируем с подкластером если модель привязана
        if (data.resultId) {
          await syncToSubcluster(data.resultId, selectedModelData.name);
        }
      }
    } catch (error) {
      console.error('Search error:', error);
    } finally {
      setIsSearching(false);
    }
  };

  // Переход к результатам
  const handleViewResults = () => {
    if (searchResults?.resultId) {
      router.push(`/result/${searchResults.resultId}`);
    } else {
      router.push('/result');
    }
  };

  // Копирование модели в буфер обмена
  const handleCopyModel = async () => {
    if (!selectedModelData) return;
    try {
      await navigator.clipboard.writeText(selectedModelData.content);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = selectedModelData.content;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
  };

  return (
    <MainLayout>
      <div className="h-full flex p-4 gap-4">
        {/* Models list */}
        <div className="w-72 bg-[#1a1a1a] rounded-2xl border border-white/5 overflow-hidden flex flex-col">
          <div className="p-3 border-b border-white/5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-white/60">Модели</span>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 bg-blue-500/20 text-blue-400 rounded-lg text-[10px]">{models.length}</span>
                <button 
                  onClick={() => { setIsCreating(true); setNewModelName(''); }}
                  className="w-5 h-5 flex items-center justify-center rounded-lg bg-green-500/20 hover:bg-green-500/30 text-green-400"
                  title="Создать модель"
                >
                  <svg className="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14"/></svg>
                </button>
              </div>
            </div>
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Поиск..."
              className="w-full bg-white/5 border-0 rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500/50 placeholder:text-white/30"
            />
          </div>

          {/* Create model form */}
          {isCreating && (
            <div className="p-3 border-b border-white/5 bg-black/20">
              <input
                type="text"
                value={newModelName}
                onChange={(e) => setNewModelName(e.target.value)}
                placeholder="Название модели..."
                className="w-full bg-white/5 border-0 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-green-500/50 mb-2"
                autoFocus
                onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
              />
              <div className="flex gap-2">
                <button 
                  onClick={handleCreate} 
                  disabled={actionLoading || !newModelName.trim()}
                  className="flex-1 px-3 py-1.5 bg-green-500/20 text-green-400 rounded-xl text-xs hover:bg-green-500/30 disabled:opacity-50"
                >
                  Создать
                </button>
                <button 
                  onClick={() => setIsCreating(false)} 
                  className="px-3 py-1.5 bg-white/5 text-white/60 rounded-xl text-xs hover:bg-white/10"
                >
                  Отмена
                </button>
              </div>
            </div>
          )}
          
          <div className="flex-1 overflow-y-auto">
            {isLoading ? (
              <div className="p-4 flex items-center justify-center">
                <div className="w-5 h-5 border-2 border-white/20 border-t-blue-400 rounded-full animate-spin"></div>
              </div>
            ) : filteredModels.length === 0 ? (
              <div className="p-4 text-center text-white/40 text-xs">
                {searchText ? (
                  <p>Ничего не найдено</p>
                ) : (
                  <>
                    <p>Модели не найдены</p>
                    <p className="text-[10px] mt-2 text-white/30">Используйте кнопку добавления</p>
                  </>
                )}
              </div>
            ) : (
              filteredModels.map((model, index) => (
                <div
                  key={model.id}
                  className={`flex items-center gap-2 px-3 py-2 cursor-pointer transition-colors ${
                    selectedModel === model.id 
                      ? 'bg-blue-500/20 text-blue-400' 
                      : 'hover:bg-white/5 text-white/70'
                  }`}
                  onClick={() => setSelectedModel(model.id)}
                >
                  <span className="w-5 h-5 flex items-center justify-center rounded bg-white/5 text-[10px] text-white/40">
                    {index + 1}
                  </span>
                  <span className="font-medium text-xs truncate">{model.name}</span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Model content */}
        <div className="flex-1 bg-[#1a1a1a] rounded-2xl border border-white/5 overflow-hidden flex flex-col">
          {selectedModelData ? (
            <>
              <div className="p-4 border-b border-white/5">
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    {isRenaming ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          className="flex-1 bg-white/5 border-0 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500/50"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRename();
                            if (e.key === 'Escape') setIsRenaming(false);
                          }}
                        />
                        <button onClick={handleRename} disabled={actionLoading} className="px-3 py-1.5 bg-blue-500/20 text-blue-400 rounded-xl text-xs hover:bg-blue-500/30">
                          Сохранить
                        </button>
                        <button onClick={() => setIsRenaming(false)} className="px-3 py-1.5 bg-white/5 text-white/60 rounded-xl text-xs hover:bg-white/10">
                          Отмена
                        </button>
                      </div>
                    ) : (
                      <>
                        <h2 className="text-sm font-semibold">{selectedModelData.name}</h2>
                        <p className="text-[10px] text-white/40 mt-0.5">Построчные формулы для Wordstat</p>
                      </>
                    )}
                  </div>
                  {!isRenaming && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => { setIsRenaming(true); setRenameValue(selectedModelData.name); }}
                        className="px-3 py-1.5 bg-white/5 text-white/60 rounded-xl text-xs hover:bg-white/10"
                        title="Переименовать"
                      >
                        Переименовать
                      </button>
                      <button
                        onClick={handleDelete}
                        disabled={actionLoading}
                        className="px-3 py-1.5 bg-red-500/20 text-red-400 rounded-xl text-xs hover:bg-red-500/30"
                        title="Удалить"
                      >
                        Удалить
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Actions bar */}
              <div className="p-3 border-b border-white/5 flex gap-2">
                <button onClick={handleCopyModel} className="px-3 py-1.5 bg-white/5 hover:bg-white/10 rounded-xl text-xs text-white/60">
                  Копировать
                </button>
                <button
                  onClick={handleRunSearch}
                  disabled={isSearching}
                  className="px-3 py-1.5 bg-blue-500/20 hover:bg-blue-500/30 rounded-xl text-xs text-blue-400 flex items-center gap-2"
                >
                  {isSearching ? (
                    <div className="w-3 h-3 border-2 border-blue-400/30 border-t-blue-400 rounded-full animate-spin"></div>
                  ) : (
                    <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
                  )}
                  {isSearching ? 'Поиск...' : 'Запустить'}
                </button>
                {!isEditing ? (
                  <button onClick={() => setIsEditing(true)} className="px-3 py-1.5 bg-white/5 hover:bg-white/10 rounded-xl text-xs text-white/60">
                    Редактировать
                  </button>
                ) : (
                  <>
                    <button onClick={handleSaveContent} disabled={actionLoading} className="px-3 py-1.5 bg-green-500/20 hover:bg-green-500/30 rounded-xl text-xs text-green-400">
                      Сохранить
                    </button>
                    <button onClick={() => { setIsEditing(false); setEditContent(selectedModelData.content); }} className="px-3 py-1.5 bg-white/5 hover:bg-white/10 rounded-xl text-xs text-white/60">
                      Отмена
                    </button>
                  </>
                )}
              </div>
              
              <div className="flex-1 overflow-auto p-4">
                {/* Model formula */}
                <div className="bg-black/30 rounded-2xl overflow-hidden mb-4">
                  <div className="px-4 py-2 border-b border-white/5 flex items-center justify-between">
                    <span className="text-xs text-white/40">Формулы запросов</span>
                    <span className="text-[10px] text-white/30">
                      {(isEditing ? editContent : selectedModelData.content).split('\n').filter(l => l.trim()).length} строк
                    </span>
                  </div>
                  <div className="p-4">
                    {isEditing ? (
                      <textarea
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        className="w-full h-64 bg-transparent border-0 text-xs font-mono text-green-400 focus:outline-none resize-none leading-relaxed"
                        placeholder="Каждая строка — отдельная формула запроса..."
                      />
                    ) : (
                      <pre className="text-xs whitespace-pre-wrap font-mono text-green-400 leading-relaxed">
                        {selectedModelData.content || 'Пустая модель — нажмите "Редактировать"'}
                      </pre>
                    )}
                  </div>
                </div>

                {/* Search results */}
                {searchResults && (
                  <div className="bg-green-500/10 border border-green-500/20 rounded-2xl p-4">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs text-green-400">Результаты поиска</span>
                      <span className="text-lg font-bold text-green-400">
                        {searchResults.count.toLocaleString('ru-RU')}
                      </span>
                    </div>
                    <button onClick={handleViewResults} className="w-full px-3 py-2 bg-green-500/20 hover:bg-green-500/30 rounded-xl text-xs text-green-400 flex items-center justify-center gap-2">
                      Посмотреть результаты
                      <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
                    </button>
                  </div>
                )}

                {/* Help section */}
                <div className="mt-6 bg-white/5 rounded-2xl p-4">
                  <p className="text-xs font-medium text-white/60 mb-3">Формат модели</p>
                  <div className="space-y-2 text-[11px]">
                    <p className="text-white/40">Каждая строка — отдельная формула запроса для Wordstat.</p>
                    <div className="bg-black/30 rounded-xl p-3 font-mono text-green-400 text-[10px] space-y-1">
                      <div>экскурсия +из +москвы</div>
                      <div>тур (однодневный | на день)</div>
                      <div>путешествие +выходного +дня</div>
                    </div>
                    <p className="text-white/30">Результаты всех строк объединяются.</p>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-white/30">
              <div className="text-center">
                <svg className="w-12 h-12 mx-auto mb-4 text-white/20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/>
                </svg>
                <p className="text-sm">Выберите модель</p>
                <p className="text-xs mt-2 text-white/20">или создайте новую</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </MainLayout>
  );
}
