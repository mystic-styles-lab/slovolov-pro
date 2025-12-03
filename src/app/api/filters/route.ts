import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

const BASE_PATH = 'C:\\Users\\a.nikolyuk\\Desktop\\Запросы';
const FILTERS_PATH = path.join(BASE_PATH, 'Фильтры');

interface Filter {
  id: string;
  name: string;
  path: string;
  items: string[];
  category: string;
}

// Создаем директорию если не существует
function ensureFiltersDir() {
  if (!fs.existsSync(FILTERS_PATH)) {
    fs.mkdirSync(FILTERS_PATH, { recursive: true });
  }
}

export async function GET() {
  try {
    ensureFiltersDir();

    const filters: Filter[] = [];
    const files = fs.readdirSync(FILTERS_PATH);

    for (const file of files) {
      // Пропускаем README и структуру
      if (file.endsWith('.md')) continue;
      
      const filePath = path.join(FILTERS_PATH, file);
      const stat = fs.statSync(filePath);
      
      let items: string[] = [];
      
      if (stat.isFile()) {
        // Это файл - читаем содержимое
        const content = fs.readFileSync(filePath, 'utf-8');
        items = content.split('\n').map((s) => s.trim()).filter(Boolean);
      } else if (stat.isDirectory()) {
        // Это папка - читаем все файлы внутри
        const subFiles = fs.readdirSync(filePath);
        for (const subFile of subFiles) {
          const subPath = path.join(filePath, subFile);
          if (fs.statSync(subPath).isFile()) {
            const content = fs.readFileSync(subPath, 'utf-8');
            const subItems = content.split('\n').map((s) => s.trim()).filter(Boolean);
            items.push(...subItems);
          }
        }
      }
      
      // Получаем имя без расширения
      const name = file.replace('.txt', '');
      const parts = name.split('_');
      const category = parts.length > 1 ? parts[0] : 'general';

      filters.push({
        id: file,
        name: name,
        path: filePath,
        items,
        category,
      });
    }
    
    // Сортировка по номеру
    filters.sort((a, b) => {
      const numA = parseInt(a.name.split('_')[0]) || 999;
      const numB = parseInt(b.name.split('_')[0]) || 999;
      return numA - numB;
    });

    return NextResponse.json(filters);
  } catch (error) {
    console.error('Error reading filters:', error);
    return NextResponse.json([]);
  }
}

export async function POST(request: Request) {
  try {
    const { name, items } = await request.json();
    
    if (!name) {
      return NextResponse.json({ error: 'Name is required' }, { status: 400 });
    }

    ensureFiltersDir();
    
    const filename = `${name}.txt`;
    const filePath = path.join(FILTERS_PATH, filename);
    
    if (fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'Filter already exists' }, { status: 409 });
    }
    
    const content = Array.isArray(items) ? items.join('\n') : '';
    fs.writeFileSync(filePath, content, 'utf-8');

    const nameParts = name.split('_');
    const category = nameParts.length > 1 ? nameParts[0] : 'general';

    return NextResponse.json({ 
      success: true, 
      filter: {
        id: filename,
        name: name,
        path: filePath,
        items: items || [],
        category,
      }
    });
  } catch (error) {
    console.error('Error creating filter:', error);
    return NextResponse.json({ error: 'Failed to create filter' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const { id, name, items } = await request.json();
    
    if (!id) {
      return NextResponse.json({ error: 'ID is required' }, { status: 400 });
    }

    const oldFilePath = path.join(FILTERS_PATH, id);
    
    if (!fs.existsSync(oldFilePath)) {
      return NextResponse.json({ error: 'Filter not found' }, { status: 404 });
    }

    // Переименование
    if (name) {
      const newFilename = `${name}.txt`;
      const newFilePath = path.join(FILTERS_PATH, newFilename);
      
      if (newFilename !== id && fs.existsSync(newFilePath)) {
        return NextResponse.json({ error: 'Filter with this name already exists' }, { status: 409 });
      }
      
      // Сохраняем контент
      const currentContent = fs.readFileSync(oldFilePath, 'utf-8');
      const newContent = items !== undefined 
        ? (Array.isArray(items) ? items.join('\n') : '') 
        : currentContent;
      
      if (newFilename !== id) {
        fs.unlinkSync(oldFilePath);
      }
      fs.writeFileSync(newFilePath, newContent, 'utf-8');
      
      const nameParts = name.split('_');
      const category = nameParts.length > 1 ? nameParts[0] : 'general';
      
      return NextResponse.json({ 
        success: true, 
        filter: {
          id: newFilename,
          name: name,
          path: newFilePath,
          items: newContent.split('\n').filter(Boolean),
          category,
        }
      });
    }

    // Просто обновляем items
    const content = Array.isArray(items) ? items.join('\n') : '';
    fs.writeFileSync(oldFilePath, content, 'utf-8');

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error updating filter:', error);
    return NextResponse.json({ error: 'Failed to update filter' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    
    if (!id) {
      return NextResponse.json({ error: 'ID is required' }, { status: 400 });
    }

    const filePath = path.join(FILTERS_PATH, id);
    
    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'Filter not found' }, { status: 404 });
    }
    
    fs.unlinkSync(filePath);
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting filter:', error);
    return NextResponse.json({ error: 'Failed to delete filter' }, { status: 500 });
  }
}
