import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

const SLOVOLOV_API = 'https://slovolov.vercel.app/api/yandex-wordstat/top-requests';
const AUTH_HEADER = 'Basic YWRtaW46dnN0cmF2ZWw5OTU=';
const BASE_PATH = 'C:\\Users\\a.nikolyuk\\Desktop\\Запросы';
const MODELS_PATH = path.join(BASE_PATH, 'Модели поиска');
const FILTERS_PATH = path.join(BASE_PATH, 'База знаний');
const RESULTS_PATH = path.join(BASE_PATH, 'Результаты подкластеров');
const HISTORY_PATH = path.join(BASE_PATH, 'История');

interface SubclusterConfig {
  subclusterId: string;
  models: string[];
  filters: string[];
}

interface SearchResult {
  query: string;
  count: number;
}

interface SubclusterResult {
  subclusterId: string;
  subclusterName: string;
  clusterId: string;
  clusterName: string;
  models: string[];
  filters: string[];
  queries: SearchResult[];
  filteredQueries: SearchResult[];
  totalImpressions: number;
  updatedAt: string;
}

// Генерация ID
function generateId(): string {
  const now = new Date();
  const date = now.toISOString().slice(0, 10).replace(/-/g, '');
  const time = now.toISOString().slice(11, 19).replace(/:/g, '');
  const random = Math.random().toString(36).substring(2, 8);
  return `${date}_${time}_${random}`;
}

// Сохранение в историю
function saveToHistory(entry: { type: string; description: string; details?: string }) {
  try {
    if (!fs.existsSync(HISTORY_PATH)) {
      fs.mkdirSync(HISTORY_PATH, { recursive: true });
    }
    
    const historyFile = path.join(HISTORY_PATH, 'history.json');
    let history: Array<{ id: string; timestamp: number; type: string; description: string; details?: string }> = [];
    
    if (fs.existsSync(historyFile)) {
      try {
        history = JSON.parse(fs.readFileSync(historyFile, 'utf-8'));
      } catch {
        history = [];
      }
    }
    
    history.unshift({
      id: generateId(),
      timestamp: Date.now(),
      type: entry.type,
      description: entry.description,
      details: entry.details,
    });
    
    if (history.length > 1000) {
      history = history.slice(0, 1000);
    }
    
    fs.writeFileSync(historyFile, JSON.stringify(history, null, 2), 'utf-8');
  } catch (error) {
    console.error('Failed to save history:', error);
  }
}

// Загрузка модели поиска
function loadModel(modelId: string): string | null {
  try {
    const modelPath = path.join(MODELS_PATH, modelId);
    console.log(`[loadModel] Trying to load model: ${modelId}`);
    console.log(`[loadModel] Full path: ${modelPath}`);
    
    if (fs.existsSync(modelPath)) {
      const content = fs.readFileSync(modelPath, 'utf-8').trim();
      console.log(`[loadModel] Loaded successfully, content length: ${content.length}`);
      return content;
    }
    
    const modelPathTxt = path.join(MODELS_PATH, modelId.endsWith('.txt') ? modelId : `${modelId}.txt`);
    console.log(`[loadModel] Trying alt path: ${modelPathTxt}`);
    
    if (fs.existsSync(modelPathTxt)) {
      const content = fs.readFileSync(modelPathTxt, 'utf-8').trim();
      console.log(`[loadModel] Loaded from alt path, content length: ${content.length}`);
      return content;
    }
    
    console.log(`[loadModel] Model not found: ${modelId}`);
    return null;
  } catch (error) {
    console.error(`[loadModel] Error loading model ${modelId}:`, error);
    return null;
  }
}

// Загрузка фильтра (минус-слов)
function loadFilter(filterId: string): string[] {
  try {
    // Фильтры могут быть в разных местах
    const possiblePaths = [
      path.join(FILTERS_PATH, filterId),
      path.join(FILTERS_PATH, 'Кластер 1 - Тип тура', filterId),
      path.join(BASE_PATH, 'Фильтры', filterId),
    ];
    
    for (const filterPath of possiblePaths) {
      if (fs.existsSync(filterPath)) {
        const stat = fs.statSync(filterPath);
        if (stat.isDirectory()) {
          // Читаем все файлы из директории
          const items: string[] = [];
          const files = fs.readdirSync(filterPath);
          for (const file of files) {
            const filePath = path.join(filterPath, file);
            if (fs.statSync(filePath).isFile()) {
              const content = fs.readFileSync(filePath, 'utf-8');
              content.split('\n').forEach(line => {
                const word = line.trim().toLowerCase();
                if (word) items.push(word);
              });
            }
          }
          return items;
        } else {
          // Это файл
          const content = fs.readFileSync(filterPath, 'utf-8');
          return content.split('\n').map(line => line.trim().toLowerCase()).filter(Boolean);
        }
      }
    }
    return [];
  } catch {
    return [];
  }
}

// Поиск запросов через API
async function searchQueries(query: string, numPhrases: number = 200): Promise<SearchResult[]> {
  try {
    const response = await fetch(SLOVOLOV_API, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': AUTH_HEADER,
      },
      body: JSON.stringify({
        phrase: query,
        numPhrases,
        regionId: 213,
      }),
    });

    if (!response.ok) {
      console.error(`API error for "${query}": ${response.status}`);
      return [];
    }

    const data = await response.json();
    return (data.topRequests || []).map((item: { query: string; count: number }) => ({
      query: item.query,
      count: item.count,
    }));
  } catch (error) {
    console.error(`Search error for "${query}":`, error);
    return [];
  }
}

// Фильтрация запросов
function filterQueries(queries: SearchResult[], minusWords: Set<string>): SearchResult[] {
  if (minusWords.size === 0) return queries;
  
  const wordsArray = Array.from(minusWords);
  
  return queries.filter(item => {
    const queryLower = item.query.toLowerCase();
    for (let i = 0; i < wordsArray.length; i++) {
      if (queryLower.includes(wordsArray[i])) {
        return false;
      }
    }
    return true;
  });
}

// Сохранение результата подкластера
function saveSubclusterResult(result: SubclusterResult) {
  try {
    if (!fs.existsSync(RESULTS_PATH)) {
      fs.mkdirSync(RESULTS_PATH, { recursive: true });
    }
    
    const fileName = `${result.subclusterId.replace(/[^a-zA-Zа-яА-Я0-9_-]/g, '_')}.json`;
    const filePath = path.join(RESULTS_PATH, fileName);
    fs.writeFileSync(filePath, JSON.stringify(result, null, 2), 'utf-8');
    
    return true;
  } catch (error) {
    console.error('Error saving subcluster result:', error);
    return false;
  }
}

export async function POST(request: Request) {
  try {
    const { configs, clusters } = await request.json() as { 
      configs: SubclusterConfig[]; 
      clusters: { id: string; name: string; types: { id: string; name: string }[] }[] 
    };

    if (!configs || !Array.isArray(configs) || configs.length === 0) {
      return NextResponse.json({ error: 'No configs provided' }, { status: 400 });
    }

    const results: {
      subclusterId: string;
      subclusterName: string;
      status: 'success' | 'error' | 'skipped';
      queriesCount: number;
      filteredCount: number;
      totalImpressions: number;
      error?: string;
    }[] = [];

    for (const config of configs) {
      // Пропускаем если нет моделей
      if (!config.models || config.models.length === 0) {
        results.push({
          subclusterId: config.subclusterId,
          subclusterName: config.subclusterId,
          status: 'skipped',
          queriesCount: 0,
          filteredCount: 0,
          totalImpressions: 0,
          error: 'No models configured',
        });
        continue;
      }

      try {
        // Находим информацию о подкластере
        let clusterName = '';
        let subclusterName = '';
        let clusterId = '';
        
        for (const cluster of clusters) {
          const subcluster = cluster.types.find(t => t.id === config.subclusterId);
          if (subcluster) {
            clusterId = cluster.id;
            clusterName = cluster.name;
            subclusterName = subcluster.name;
            break;
          }
        }

        // Загружаем модели и делаем поиск
        const allQueries: SearchResult[] = [];
        const loadedModels: string[] = [];
        const missingModels: string[] = [];
        
        console.log(`[batch-update] Processing subcluster: ${config.subclusterId}`);
        console.log(`[batch-update] Models to load: ${config.models.join(', ')}`);
        
        for (const modelId of config.models) {
          const modelContent = loadModel(modelId);
          if (modelContent) {
            loadedModels.push(modelId);
            // Модель может содержать несколько запросов (по строкам)
            const searchTerms = modelContent.split('\n').map(s => s.trim()).filter(Boolean);
            console.log(`[batch-update] Model ${modelId} has ${searchTerms.length} search terms`);
            
            for (const term of searchTerms) {
              console.log(`[batch-update] Searching for: "${term}"`);
              const queries = await searchQueries(term, 200);
              console.log(`[batch-update] Got ${queries.length} results for "${term}"`);
              allQueries.push(...queries);
              
              // Небольшая пауза между запросами
              await new Promise(resolve => setTimeout(resolve, 300));
            }
          } else {
            missingModels.push(modelId);
            console.warn(`[batch-update] Model not found: ${modelId}`);
          }
        }
        
        console.log(`[batch-update] Total queries: ${allQueries.length}, loaded models: ${loadedModels.length}, missing: ${missingModels.length}`);

        // Если все модели не найдены, пропускаем
        if (loadedModels.length === 0 && missingModels.length > 0) {
          results.push({
            subclusterId: config.subclusterId,
            subclusterName: subclusterName || config.subclusterId,
            status: 'error',
            queriesCount: 0,
            filteredCount: 0,
            totalImpressions: 0,
            error: `Модели не найдены: ${missingModels.join(', ')}`,
          });
          continue;
        }

        // Удаляем дубликаты по query
        const uniqueQueries = Array.from(
          new Map(allQueries.map(q => [q.query.toLowerCase(), q])).values()
        );

        // Загружаем фильтры и объединяем минус-слова
        const minusWords = new Set<string>();
        for (const filterId of config.filters) {
          const words = loadFilter(filterId);
          words.forEach(w => minusWords.add(w));
        }

        // Фильтруем
        const filteredQueries = filterQueries(uniqueQueries, minusWords);
        const totalImpressions = filteredQueries.reduce((sum, q) => sum + q.count, 0);

        // Сохраняем результат
        const result: SubclusterResult = {
          subclusterId: config.subclusterId,
          subclusterName,
          clusterId,
          clusterName,
          models: config.models,
          filters: config.filters,
          queries: uniqueQueries,
          filteredQueries,
          totalImpressions,
          updatedAt: new Date().toISOString(),
        };

        saveSubclusterResult(result);

        results.push({
          subclusterId: config.subclusterId,
          subclusterName,
          status: 'success',
          queriesCount: uniqueQueries.length,
          filteredCount: filteredQueries.length,
          totalImpressions,
        });

      } catch (error) {
        results.push({
          subclusterId: config.subclusterId,
          subclusterName: config.subclusterId,
          status: 'error',
          queriesCount: 0,
          filteredCount: 0,
          totalImpressions: 0,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    // Сохраняем в историю
    const successCount = results.filter(r => r.status === 'success').length;
    const totalQueries = results.reduce((sum, r) => sum + r.queriesCount, 0);
    const totalFiltered = results.reduce((sum, r) => sum + r.filteredCount, 0);
    const subclusterNames = results.map(r => r.subclusterName).join(', ');
    
    saveToHistory({
      type: 'batch_update',
      description: `Массовое обновление ${results.length} подкластеров (${successCount} успешно)`,
      details: `Всего запросов: ${totalQueries}, после фильтрации: ${totalFiltered}. Подкластеры: ${subclusterNames}`,
    });

    return NextResponse.json({
      success: true,
      processed: results.length,
      results,
    });

  } catch (error) {
    console.error('Batch update error:', error);
    
    // Сохраняем ошибку в историю
    saveToHistory({
      type: 'batch_update',
      description: 'Ошибка массового обновления',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return NextResponse.json(
      { error: 'Batch update failed', message: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

// GET - получить результаты подкластера
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const subclusterId = searchParams.get('subclusterId');

    if (!subclusterId) {
      // Вернуть все результаты
      if (!fs.existsSync(RESULTS_PATH)) {
        return NextResponse.json([]);
      }
      
      const files = fs.readdirSync(RESULTS_PATH).filter(f => f.endsWith('.json'));
      const results: SubclusterResult[] = [];
      
      for (const file of files) {
        try {
          const content = fs.readFileSync(path.join(RESULTS_PATH, file), 'utf-8');
          results.push(JSON.parse(content));
        } catch {
          // Skip invalid files
        }
      }
      
      return NextResponse.json(results);
    }

    // Вернуть конкретный результат
    const fileName = `${subclusterId.replace(/[^a-zA-Zа-яА-Я0-9_-]/g, '_')}.json`;
    const filePath = path.join(RESULTS_PATH, fileName);
    
    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'Result not found' }, { status: 404 });
    }
    
    const content = fs.readFileSync(filePath, 'utf-8');
    return NextResponse.json(JSON.parse(content));

  } catch (error) {
    console.error('Get results error:', error);
    return NextResponse.json(
      { error: 'Failed to get results', message: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
