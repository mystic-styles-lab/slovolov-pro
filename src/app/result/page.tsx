'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import MainLayout from '@/components/MainLayout';
import * as XLSX from 'xlsx';

interface ResultItem {
  query: string;
  count: number;
}

interface SubclusterResult {
  subclusterId: string;
  subclusterName: string;
  clusterId: string;
  clusterName: string;
  queries: ResultItem[];
  filteredQueries: ResultItem[];
  totalImpressions: number;
  updatedAt: string;
}

interface Cluster {
  id: string;
  name: string;
  types: { id: string; name: string; path: string }[];
}

interface Filter {
  id: string;
  name: string;
  items: string[];
}

interface SubclusterStats {
  subclusterId: string;
  queriesCount: number;
  filteredCount: number;
  totalImpressions: number;
  updatedAt: string | null;
}

type FrequencyCategory = 'all' | 'high' | 'medium' | 'low';

export default function ResultPage() {
  const [clusters, setClusters] = useState<Cluster[]>([]);
  const [filters, setFilters] = useState<Filter[]>([]);
  const [subclusterStats, setSubclusterStats] = useState<Record<string, SubclusterStats>>({});
  
  const [selectedSubcluster, setSelectedSubcluster] = useState<string | null>(null);
  const [subclusterData, setSubclusterData] = useState<SubclusterResult | null>(null);
  
  const [selectedFilters, setSelectedFilters] = useState<string[]>([]);
  const [applyFilters, setApplyFilters] = useState(false);
  
  const [searchText, setSearchText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<FrequencyCategory>('all');
  const [copied, setCopied] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingResult, setIsLoadingResult] = useState(false);
  const [expandedClusters, setExpandedClusters] = useState<Record<string, boolean>>({});

  const loadData = useCallback(async () => {
    try {
      const [clustersRes, filtersRes, statsRes] = await Promise.all([
        fetch('/api/clusters'),
        fetch('/api/filters'),
        fetch('/api/subcluster-stats'),
      ]);
      
      const clustersData = await clustersRes.json();
      const filtersData = await filtersRes.json();
      const statsData = await statsRes.json();
      
      setClusters(Array.isArray(clustersData) ? clustersData : []);
      setFilters(Array.isArray(filtersData) ? filtersData : []);
      setSubclusterStats(statsData || {});
      
      // Раскрываем все кластеры по умолчанию
      const expanded: Record<string, boolean> = {};
      clustersData.forEach((c: Cluster) => { expanded[c.id] = true; });
      setExpandedClusters(expanded);
      
    } catch (error) {
      console.error('Load error:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadSubclusterData = useCallback(async (subclusterId: string) => {
    setIsLoadingResult(true);
    try {
      const fileName = subclusterId.replace(/[^a-zA-Zа-яА-Я0-9_-]/g, '_');
      const res = await fetch(`/api/subcluster-results?id=${encodeURIComponent(fileName)}`);
      if (res.ok) {
        const data = await res.json();
        setSubclusterData(data);
      } else {
        setSubclusterData(null);
      }
    } catch (error) {
      console.error('Load subcluster error:', error);
      setSubclusterData(null);
    } finally {
      setIsLoadingResult(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);
  useEffect(() => { 
    if (selectedSubcluster) loadSubclusterData(selectedSubcluster); 
  }, [selectedSubcluster, loadSubclusterData]);

  const minusWords = useMemo(() => {
    if (!applyFilters || selectedFilters.length === 0) return new Set<string>();
    const words = new Set<string>();
    selectedFilters.forEach((filterId) => {
      const filter = filters.find((f) => f.id === filterId);
      if (filter) filter.items.forEach((item) => words.add(item.toLowerCase()));
    });
    return words;
  }, [filters, selectedFilters, applyFilters]);

  // Используем filteredQueries из подкластера как базу
  const baseItems = useMemo(() => {
    if (!subclusterData) return [];
    return subclusterData.filteredQueries || subclusterData.queries || [];
  }, [subclusterData]);

  const filteredItems = useMemo(() => {
    let items = baseItems;
    
    // Дополнительная фильтрация минус-словами (если выбраны новые фильтры)
    if (applyFilters && minusWords.size > 0) {
      items = items.filter((item) => {
        const queryLower = item.query.toLowerCase();
        const wordsArray = Array.from(minusWords);
        for (let i = 0; i < wordsArray.length; i++) {
          if (queryLower.includes(wordsArray[i])) return false;
        }
        return true;
      });
    }
    
    if (categoryFilter !== 'all') {
      items = items.filter((item) => {
        if (categoryFilter === 'high') return item.count >= 10000;
        if (categoryFilter === 'medium') return item.count >= 2000 && item.count < 10000;
        if (categoryFilter === 'low') return item.count < 2000;
        return true;
      });
    }
    
    if (searchText) {
      const lower = searchText.toLowerCase();
      items = items.filter((item) => item.query.toLowerCase().includes(lower));
    }
    
    return items;
  }, [baseItems, categoryFilter, searchText, applyFilters, minusWords]);

  // Подсчёт по категориям
  const categoryCounts = useMemo(() => {
    let items = baseItems;
    
    if (applyFilters && minusWords.size > 0) {
      items = items.filter((item) => {
        const queryLower = item.query.toLowerCase();
        const wordsArray = Array.from(minusWords);
        for (let i = 0; i < wordsArray.length; i++) {
          if (queryLower.includes(wordsArray[i])) return false;
        }
        return true;
      });
    }
    
    if (searchText) {
      const lower = searchText.toLowerCase();
      items = items.filter((item) => item.query.toLowerCase().includes(lower));
    }
    
    return {
      all: items.length,
      high: items.filter(i => i.count >= 10000).length,
      medium: items.filter(i => i.count >= 2000 && i.count < 10000).length,
      low: items.filter(i => i.count < 2000).length,
    };
  }, [baseItems, applyFilters, minusWords, searchText]);

  const stats = useMemo(() => {
    return {
      total: baseItems.length,
      filtered: filteredItems.length,
      removed: baseItems.length - filteredItems.length,
      totalFreq: filteredItems.reduce((sum, i) => sum + i.count, 0),
    };
  }, [baseItems, filteredItems]);

  const resultText = useMemo(() => filteredItems.map((i) => i.query).join('\n'), [filteredItems]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(resultText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = resultText;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownloadTxt = () => {
    const blob = new Blob([resultText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${subclusterData?.subclusterName || 'keywords'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadXlsx = () => {
    if (!subclusterData) return;
    const data = filteredItems.map((item, i) => ({ '#': i + 1, 'Запрос': item.query, 'Частотность': item.count }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Keywords');
    ws['!cols'] = [{ wch: 5 }, { wch: 50 }, { wch: 12 }];
    XLSX.writeFile(wb, `${subclusterData.subclusterName}.xlsx`);
  };

  const toggleFilter = (id: string) => setSelectedFilters((prev) => 
    prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
  );

  const selectAllFilters = () => setSelectedFilters(filters.map(f => f.id));
  const clearFilters = () => setSelectedFilters([]);

  const toggleCluster = (id: string) => {
    setExpandedClusters(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSelectSubcluster = (subclusterId: string) => {
    setSelectedSubcluster(subclusterId);
  };

  return (
    <MainLayout>
      <div className="h-full flex gap-3 p-3">
        {/* Left sidebar - Подкластеры */}
        <div className="w-64 bg-[#1a1a1a] rounded-2xl border border-white/5 overflow-hidden flex flex-col">
          <div className="px-3 py-2 border-b border-white/5 flex items-center justify-between">
            <span className="text-xs font-medium text-white/60">Подкластеры</span>
          </div>
          <div className="flex-1 overflow-y-auto">
            {isLoading ? (
              <div className="p-3 flex justify-center"><div className="spinner"></div></div>
            ) : clusters.length === 0 ? (
              <div className="p-3 text-center text-white/30 text-[10px]">Нет кластеров</div>
            ) : (
              clusters.map((cluster) => (
                <div key={cluster.id}>
                  {/* Заголовок кластера */}
                  <div 
                    className="px-3 py-1.5 bg-white/3 text-white/50 text-[10px] font-medium cursor-pointer hover:bg-white/5 flex items-center gap-1"
                    onClick={() => toggleCluster(cluster.id)}
                  >
                    <svg 
                      className={`w-2.5 h-2.5 transition-transform ${expandedClusters[cluster.id] ? 'rotate-90' : ''}`} 
                      viewBox="0 0 24 24" 
                      fill="currentColor"
                    >
                      <path d="M8 5l10 7-10 7V5z"/>
                    </svg>
                    <span className="flex-1 truncate">{cluster.name.replace(/^Кластер \d+ - /, '')}</span>
                    <span className="text-white/30">{cluster.types.length}</span>
                  </div>
                  
                  {/* Подкластеры */}
                  {expandedClusters[cluster.id] && cluster.types.map((type) => {
                    const typeStat = subclusterStats[type.id];
                    const hasData = typeStat && typeStat.filteredCount > 0;
                    const isSelected = selectedSubcluster === type.id;
                    
                    return (
                      <label
                        key={type.id}
                        className={`flex items-center gap-2 px-3 py-1.5 cursor-pointer text-[10px] transition-all ${
                          isSelected 
                            ? 'bg-blue-500/15 border-l-2 border-l-blue-500' 
                            : hasData 
                              ? 'hover:bg-white/5' 
                              : 'opacity-40 hover:bg-white/3'
                        }`}
                        onClick={() => handleSelectSubcluster(type.id)}
                      >
                        {/* Радиокнопка */}
                        <div className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                          isSelected 
                            ? 'border-blue-500 bg-blue-500' 
                            : hasData 
                              ? 'border-white/30' 
                              : 'border-white/15'
                        }`}>
                          {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white"></div>}
                        </div>
                        
                        <span className={`flex-1 truncate ${isSelected ? 'text-blue-400' : 'text-white/70'}`}>
                          {type.name}
                        </span>
                        
                        {/* Счётчик запросов */}
                        {hasData && (
                          <span className="px-1.5 py-0.5 bg-cyan-500/20 text-cyan-400 rounded text-[9px]">
                            {typeStat.filteredCount.toLocaleString()}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="w-48 bg-[#1a1a1a] rounded-2xl border border-white/5 overflow-hidden flex flex-col">
          <div className="px-3 py-2 border-b border-white/5 flex items-center justify-between">
            <span className="text-xs font-medium text-white/60">Фильтры</span>
            <label className="flex items-center gap-1 text-[10px] cursor-pointer">
              <input type="checkbox" checked={applyFilters} onChange={(e) => setApplyFilters(e.target.checked)} className="w-3 h-3 accent-blue-500" />
              <span className="text-white/40">Вкл</span>
            </label>
          </div>
          <div className="px-2 py-1.5 border-b border-white/5 flex gap-1">
            <button onClick={selectAllFilters} className="flex-1 text-[9px] py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/50">Все</button>
            <button onClick={clearFilters} className="flex-1 text-[9px] py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/50">Сбросить</button>
          </div>
          <div className="flex-1 overflow-y-auto">
            {filters.map((f) => (
              <label
                key={f.id}
                className={`flex items-center gap-2 px-2 py-1 cursor-pointer text-[10px] transition-all ${
                  selectedFilters.includes(f.id) ? 'bg-blue-500/10' : 'hover:bg-white/3'
                }`}
              >
                <input
                  type="checkbox"
                  checked={selectedFilters.includes(f.id)}
                  onChange={() => toggleFilter(f.id)}
                  className="w-3 h-3 accent-blue-500"
                />
                <span className="flex-1 truncate text-white/70">{f.name.replace('.txt', '')}</span>
                <span className="text-white/30">{f.items.length}</span>
              </label>
            ))}
          </div>
          {applyFilters && selectedFilters.length > 0 && (
            <div className="px-3 py-2 border-t border-white/5 text-[10px] space-y-0.5">
              <div className="text-white/40">Минус-слов: <span className="text-white/70">{minusWords.size}</span></div>
              <div className="text-red-400/80">Удалено: {stats.removed}</div>
            </div>
          )}
        </div>

        {/* Main content */}
        <div className="flex-1 flex flex-col gap-3">
          {/* Top bar */}
          <div className="bg-[#1a1a1a] rounded-2xl border border-white/5 px-4 py-2.5 flex items-center gap-4">
            <div className="flex items-center gap-6 text-[11px]">
              <div><span className="text-white/40">Всего</span> <span className="font-semibold text-white/90">{stats.total}</span></div>
              <div><span className="text-white/40">Показано</span> <span className="font-semibold text-green-400">{stats.filtered}</span></div>
              <div><span className="text-white/40">Охват</span> <span className="font-semibold text-blue-400">{stats.totalFreq.toLocaleString('ru-RU')}</span></div>
            </div>
            <div className="flex-1" />
            <div className="flex gap-1">
              {([
                { key: 'all', label: 'Все', color: 'blue' },
                { key: 'high', label: 'ВЧ', color: 'red' },
                { key: 'medium', label: 'СЧ', color: 'yellow' },
                { key: 'low', label: 'НЧ', color: 'green' },
              ] as const).map(({ key, label, color }) => {
                const count = categoryCounts[key];
                const isActive = categoryFilter === key;
                const colorClasses = {
                  blue: isActive ? 'bg-blue-500/20 text-blue-400' : 'bg-white/5 text-white/40 hover:bg-white/8',
                  red: isActive ? 'bg-red-500/20 text-red-400' : 'bg-white/5 text-white/40 hover:bg-white/8',
                  yellow: isActive ? 'bg-yellow-500/20 text-yellow-400' : 'bg-white/5 text-white/40 hover:bg-white/8',
                  green: isActive ? 'bg-green-500/20 text-green-400' : 'bg-white/5 text-white/40 hover:bg-white/8',
                };
                return (
                  <button
                    key={key}
                    onClick={() => setCategoryFilter(key)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-medium transition-all ${colorClasses[color]}`}
                  >
                    {label} <span className="opacity-60">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Actions bar */}
          <div className="bg-[#1a1a1a] rounded-2xl border border-white/5 px-3 py-2 flex items-center gap-2">
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Поиск..."
              className="flex-1 bg-white/5 border border-white/5 rounded-xl px-3 py-1.5 text-[11px] text-white/80 placeholder:text-white/20 focus:outline-none focus:border-blue-500/50"
            />
            <button
              onClick={handleCopy}
              disabled={!subclusterData}
              className={`px-3 py-1.5 rounded-xl text-[10px] font-medium transition-all ${
                copied ? 'bg-green-500/20 text-green-400' : 'bg-white/5 text-white/60 hover:bg-white/10'
              }`}
            >
              {copied ? 'OK!' : 'Копировать'}
            </button>
            <button onClick={handleDownloadTxt} disabled={!subclusterData} className="px-3 py-1.5 rounded-xl text-[10px] font-medium bg-white/5 text-white/60 hover:bg-white/10">.txt</button>
            <button onClick={handleDownloadXlsx} disabled={!subclusterData} className="px-3 py-1.5 rounded-xl text-[10px] font-medium bg-blue-500/20 text-blue-400 hover:bg-blue-500/30">.xlsx</button>
          </div>

          {/* Content area */}
          <div className="flex-1 bg-[#1a1a1a] rounded-2xl border border-white/5 overflow-hidden flex flex-col">
            {isLoadingResult ? (
              <div className="flex-1 flex items-center justify-center"><div className="spinner"></div></div>
            ) : subclusterData ? (
              <>
                <div className="px-4 py-2 border-b border-white/5 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-medium">{subclusterData.subclusterName}</span>
                    <span className="text-[10px] text-white/30 ml-2">{subclusterData.clusterName}</span>
                  </div>
                  <span className="text-[10px] text-white/30">Цифры не копируются</span>
                </div>
                <div className="flex-1 overflow-y-auto p-2">
                  <div className="bg-black/30 border border-white/5 rounded-xl p-2 min-h-full">
                    {filteredItems.length === 0 ? (
                      <div className="text-center text-white/30 text-[11px] py-8">Нет данных</div>
                    ) : (
                      <div className="space-y-0.5">
                        {filteredItems.map((item, idx) => {
                          const isHigh = item.count >= 10000;
                          const isMedium = item.count >= 2000 && item.count < 10000;
                          const colorClass = isHigh 
                            ? 'text-red-400' 
                            : isMedium 
                              ? 'text-yellow-400' 
                              : 'text-green-400';
                          
                          return (
                            <div 
                              key={idx}
                              className="flex items-center gap-2 px-2 py-0.5 hover:bg-white/5 rounded text-[11px] font-mono group"
                            >
                              <span 
                                className={`${colorClass} text-[10px] min-w-[60px] text-right select-none`}
                                style={{ userSelect: 'none' }}
                              >
                                {item.count.toLocaleString('ru-RU')}
                              </span>
                              <span className="text-white/70 flex-1">{item.query}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-white/20 text-[11px]">
                {selectedSubcluster 
                  ? 'Нет данных для этого подкластера. Обновите его на странице "Кластеры".'
                  : 'Выберите подкластер с данными (с циановым счётчиком)'
                }
              </div>
            )}
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
