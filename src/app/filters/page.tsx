'use client';

import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { useStore } from '@/store/store';
import MainLayout from '@/components/MainLayout';

export default function FiltersPage() {
  const searchParams = useSearchParams();
  const { filters, selectedFilter, setSelectedFilter, updateFilter, loadData } = useStore();
  const [newItemText, setNewItemText] = useState('');
  const [searchText, setSearchText] = useState('');
  const [filterSearch, setFilterSearch] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Обработка URL параметра id
  useEffect(() => {
    const filterId = searchParams.get('id');
    if (filterId && filters.length > 0) {
      // Ищем фильтр по id или по имени
      const filter = filters.find(f => f.id === filterId || f.name === filterId || f.id.includes(filterId));
      if (filter) {
        setSelectedFilter(filter.id);
      }
    }
  }, [searchParams, filters, setSelectedFilter]);

  const selectedFilterData = filters.find((f) => f.id === selectedFilter);

  // Фильтрация списка фильтров
  const filteredFilters = useMemo(() => {
    if (!searchText) return filters;
    const lower = searchText.toLowerCase();
    return filters.filter((f) => f.name.toLowerCase().includes(lower));
  }, [filters, searchText]);

  // Фильтрация элементов внутри фильтра
  const filteredItems = useMemo(() => {
    if (!selectedFilterData) return [];
    if (!filterSearch) return selectedFilterData.items;
    const lower = filterSearch.toLowerCase();
    return selectedFilterData.items.filter((item) => item.toLowerCase().includes(lower));
  }, [selectedFilterData, filterSearch]);

  // Автосохранение на сервер
  const saveToServer = useCallback(async (filterId: string, items: string[]) => {
    setIsSaving(true);
    try {
      const response = await fetch('/api/filters', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: filterId, items }),
      });
      if (response.ok) {
        setSaveStatus('saved');
        setTimeout(() => setSaveStatus('idle'), 2000);
      } else {
        setSaveStatus('error');
      }
    } catch (error) {
      console.error('Save error:', error);
      setSaveStatus('error');
    } finally {
      setIsSaving(false);
    }
  }, []);

  // Обновление с автосохранением
  const updateAndSave = useCallback((filterId: string, newItems: string[]) => {
    updateFilter(filterId, newItems);
    
    // Отменяем предыдущий таймаут
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }
    
    // Сохраняем с небольшой задержкой для группировки изменений
    saveTimeoutRef.current = setTimeout(() => {
      saveToServer(filterId, newItems);
    }, 500);
  }, [updateFilter, saveToServer]);

  // Очистка таймаута при размонтировании
  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, []);

  const handleAddItem = () => {
    if (!selectedFilter || !newItemText.trim()) return;
    const filter = filters.find((f) => f.id === selectedFilter);
    if (filter) {
      updateAndSave(selectedFilter, [...filter.items, newItemText.trim()]);
      setNewItemText('');
    }
  };

  const handleAddMultiple = () => {
    if (!selectedFilter || !newItemText.trim()) return;
    const filter = filters.find((f) => f.id === selectedFilter);
    if (filter) {
      const newItems = newItemText.split('\n').map((s) => s.trim()).filter(Boolean);
      updateAndSave(selectedFilter, [...filter.items, ...newItems]);
      setNewItemText('');
    }
  };

  const handleRemoveItem = (index: number) => {
    if (!selectedFilter) return;
    const filter = filters.find((f) => f.id === selectedFilter);
    if (filter) {
      const actualIndex = filter.items.indexOf(filteredItems[index]);
      if (actualIndex !== -1) {
        const newItems = filter.items.filter((_, i) => i !== actualIndex);
        updateAndSave(selectedFilter, newItems);
      }
    }
  };

  const handleSaveFilter = async () => {
    if (!selectedFilter || !selectedFilterData) return;
    await saveToServer(selectedFilter, selectedFilterData.items);
  };

  // Переименование фильтра
  const handleStartRename = () => {
    if (!selectedFilterData) return;
    setRenameValue(selectedFilterData.name);
    setIsRenaming(true);
  };

  const handleCancelRename = () => {
    setIsRenaming(false);
    setRenameValue('');
  };

  const handleRename = async () => {
    if (!selectedFilter || !renameValue.trim()) return;
    
    setIsSaving(true);
    try {
      const response = await fetch('/api/filters', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: selectedFilter, name: renameValue.trim() }),
      });
      
      if (response.ok) {
        const data = await response.json();
        const oldId = selectedFilter;
        const newId = data.filter.id;
        
        // Обновляем subclusterConfigs если ID изменился
        if (oldId !== newId) {
          const savedConfigs = localStorage.getItem('subclusterConfigs');
          if (savedConfigs) {
            try {
              const configs = JSON.parse(savedConfigs);
              const updatedConfigs = configs.map((cfg: { subclusterId: string; models: string[]; filters: string[] }) => ({
                ...cfg,
                filters: cfg.filters.map((fid: string) => fid === oldId ? newId : fid)
              }));
              localStorage.setItem('subclusterConfigs', JSON.stringify(updatedConfigs));
            } catch (e) {
              console.error('Error updating subcluster configs:', e);
            }
          }
        }
        
        // Обновляем выбранный фильтр на новый id
        setSelectedFilter(data.filter.id);
        await loadData();
        setSaveStatus('saved');
        setTimeout(() => setSaveStatus('idle'), 2000);
        setIsRenaming(false);
        setRenameValue('');
      } else {
        const error = await response.json();
        alert(error.error || 'Ошибка переименования');
        setSaveStatus('error');
      }
    } catch (error) {
      console.error('Rename error:', error);
      setSaveStatus('error');
    } finally {
      setIsSaving(false);
    }
  };

  // Удаление фильтра
  const handleDeleteFilter = async () => {
    if (!selectedFilter || !selectedFilterData) return;
    
    const confirmed = window.confirm(`Удалить фильтр "${selectedFilterData.name}"?`);
    if (!confirmed) return;
    
    setIsSaving(true);
    try {
      const response = await fetch(`/api/filters?id=${encodeURIComponent(selectedFilter)}`, {
        method: 'DELETE',
      });
      
      if (response.ok) {
        setSelectedFilter(null);
        await loadData();
        setSaveStatus('saved');
        setTimeout(() => setSaveStatus('idle'), 2000);
      } else {
        const error = await response.json();
        alert(error.error || 'Ошибка удаления');
        setSaveStatus('error');
      }
    } catch (error) {
      console.error('Delete error:', error);
      setSaveStatus('error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <MainLayout>
      <div className="h-full flex p-4 gap-4">
        {/* Filter list */}
        <div className="w-80 bg-dark-surface rounded border border-dark-border overflow-hidden flex flex-col">
          <div className="p-3 border-b border-dark-border">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium">Фильтры</span>
              <span className="badge badge-blue">{filters.length}</span>
            </div>
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Поиск фильтров..."
              className="input w-full text-sm"
            />
          </div>
          
          <div className="flex-1 overflow-y-auto">
            {filteredFilters.length === 0 ? (
              <div className="p-4 text-center text-dark-muted">
                {searchText ? 'Ничего не найдено' : 'Нет фильтров'}
              </div>
            ) : (
              filteredFilters.map((filter) => (
                <div
                  key={filter.id}
                  className={`list-item ${selectedFilter === filter.id ? 'list-item-active' : ''}`}
                  onClick={() => {
                    setSelectedFilter(filter.id);
                    setFilterSearch('');
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-sm truncate">{filter.name}</span>
                    <span className="badge badge-green ml-2">{filter.items.length}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Filter items */}
        <div className="flex-1 bg-dark-surface rounded border border-dark-border overflow-hidden flex flex-col">
          {selectedFilterData ? (
            <>
              <div className="p-4 border-b border-dark-border">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex-1 mr-4">
                    {isRenaming ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRename();
                            if (e.key === 'Escape') handleCancelRename();
                          }}
                          className="input flex-1 text-lg font-medium"
                          autoFocus
                        />
                        <button onClick={handleRename} className="btn btn-primary btn-sm" disabled={isSaving}>
                          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 6 9 17 4 12"/></svg>
                        </button>
                        <button onClick={handleCancelRename} className="btn btn-secondary btn-sm">
                          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <h2 className="text-lg font-medium">{selectedFilterData.name}</h2>
                        <button 
                          onClick={handleStartRename} 
                          className="p-1 hover:bg-white/10 rounded transition-colors"
                          title="Переименовать"
                        >
                          <svg className="w-4 h-4 text-dark-muted hover:text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/>
                            <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
                          </svg>
                        </button>
                        <button 
                          onClick={handleDeleteFilter} 
                          className="p-1 hover:bg-red-500/20 rounded transition-colors"
                          title="Удалить фильтр"
                        >
                          <svg className="w-4 h-4 text-dark-muted hover:text-red-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <polyline points="3 6 5 6 21 6"/>
                            <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
                            <line x1="10" y1="11" x2="10" y2="17"/>
                            <line x1="14" y1="11" x2="14" y2="17"/>
                          </svg>
                        </button>
                      </div>
                    )}
                    <p className="text-xs text-dark-muted mt-0.5">
                      {selectedFilterData.items.length} элементов
                      {filterSearch && ` (показано ${filteredItems.length})`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {isSaving && (
                      <span className="text-xs text-dark-muted">Сохранение...</span>
                    )}
                    {saveStatus === 'saved' && (
                      <span className="text-xs text-green-500">Сохранено</span>
                    )}
                    {saveStatus === 'error' && (
                      <span className="text-xs text-red-500">Ошибка</span>
                    )}
                    <button onClick={handleSaveFilter} className="btn btn-primary" disabled={isSaving}>
                      {isSaving ? 'Сохранение...' : 'Сохранить'}
                    </button>
                  </div>
                </div>
                
                {/* Search within filter */}
                <input
                  type="text"
                  value={filterSearch}
                  onChange={(e) => setFilterSearch(e.target.value)}
                  placeholder="Поиск элементов..."
                  className="input w-full"
                />
              </div>
              
              {/* Add new items */}
              <div className="p-4 border-b border-dark-border">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newItemText}
                    onChange={(e) => setNewItemText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleAddItem()}
                    placeholder="Добавить элемент (Enter для одного, Shift+Enter для нескольких)..."
                    className="input flex-1"
                  />
                  <button onClick={handleAddItem} className="btn btn-secondary">
                    Добавить
                  </button>
                  <button onClick={handleAddMultiple} className="btn btn-secondary" title="Добавить несколько (по строкам)">
                    Несколько
                  </button>
                </div>
              </div>

              {/* Items table */}
              <div className="flex-1 overflow-y-auto">
                <table className="w-full">
                  <thead className="sticky top-0 bg-dark-surface z-10">
                    <tr className="border-b border-dark-border">
                      <th className="text-left px-4 py-2 text-xs font-medium text-dark-muted w-16">#</th>
                      <th className="text-left px-4 py-2 text-xs font-medium text-dark-muted">Значение</th>
                      <th className="w-24"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredItems.map((item, index) => (
                      <tr key={index} className="border-b border-dark-border hover:bg-dark-hover transition-colors">
                        <td className="px-4 py-2 text-xs text-dark-muted">{index + 1}</td>
                        <td className="px-4 py-2 text-sm font-mono">{item}</td>
                        <td className="px-4 py-2 text-right">
                          <button
                            onClick={() => handleRemoveItem(index)}
                            className="text-xs text-red-400 hover:text-red-300 transition-colors"
                          >
                            Удалить
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                
                {filteredItems.length === 0 && (
                  <div className="p-8 text-center text-dark-muted">
                    {filterSearch ? 'Ничего не найдено' : 'Нет элементов'}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-dark-muted">
              <div className="text-center">
                <svg className="w-16 h-16 mx-auto mb-4 opacity-30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
                  <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>
                </svg>
                <p>Выберите фильтр</p>
                <p className="text-xs mt-2">для просмотра и редактирования</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </MainLayout>
  );
}
