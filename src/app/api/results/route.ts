import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

const BASE_PATH = 'C:\\Users\\a.nikolyuk\\Desktop\\Запросы';
const RESULTS_PATH = path.join(BASE_PATH, 'Результаты');

interface ResultData {
  id: string;
  modelName: string;
  query: string;
  createdAt: string;
  items: Array<{ query: string; count: number }>;
  filters?: string[];
}

// Создаем директорию если не существует
function ensureResultsDir() {
  if (!fs.existsSync(RESULTS_PATH)) {
    fs.mkdirSync(RESULTS_PATH, { recursive: true });
  }
}

// Генерация уникального ID
function generateId(): string {
  const now = new Date();
  const date = now.toISOString().slice(0, 10).replace(/-/g, '');
  const time = now.toISOString().slice(11, 19).replace(/:/g, '');
  const random = Math.random().toString(36).substring(2, 8);
  return `${date}_${time}_${random}`;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    
    ensureResultsDir();

    // Получить конкретный результат
    if (id) {
      const filePath = path.join(RESULTS_PATH, `${id}.json`);
      if (!fs.existsSync(filePath)) {
        return NextResponse.json({ error: 'Result not found' }, { status: 404 });
      }
      const content = fs.readFileSync(filePath, 'utf-8');
      return NextResponse.json(JSON.parse(content));
    }

    // Список всех результатов
    const files = fs.readdirSync(RESULTS_PATH).filter(f => f.endsWith('.json'));
    const results: Array<{ id: string; modelName: string; createdAt: string; count: number }> = [];
    
    for (const file of files) {
      try {
        const filePath = path.join(RESULTS_PATH, file);
        const content = fs.readFileSync(filePath, 'utf-8');
        const data = JSON.parse(content) as ResultData;
        results.push({
          id: data.id,
          modelName: data.modelName,
          createdAt: data.createdAt,
          count: data.items?.length || 0,
        });
      } catch {
        // Skip invalid files
      }
    }

    // Сортировка по дате (новые первые)
    results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return NextResponse.json(results);
  } catch (error) {
    console.error('Error reading results:', error);
    return NextResponse.json({ error: 'Failed to read results' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { modelName, query, items, filters } = body;
    
    ensureResultsDir();
    
    const id = generateId();
    const data: ResultData = {
      id,
      modelName: modelName || 'Unknown',
      query: query || '',
      createdAt: new Date().toISOString(),
      items: items || [],
      filters: filters || [],
    };
    
    const filePath = path.join(RESULTS_PATH, `${id}.json`);
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
    
    return NextResponse.json({ id, success: true });
  } catch (error) {
    console.error('Error saving result:', error);
    return NextResponse.json({ error: 'Failed to save result' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    
    if (!id) {
      return NextResponse.json({ error: 'ID is required' }, { status: 400 });
    }

    const filePath = path.join(RESULTS_PATH, `${id}.json`);
    
    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'Result not found' }, { status: 404 });
    }
    
    fs.unlinkSync(filePath);
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting result:', error);
    return NextResponse.json({ error: 'Failed to delete result' }, { status: 500 });
  }
}
