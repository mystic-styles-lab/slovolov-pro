import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

const BASE_PATH = 'C:\\Users\\a.nikolyuk\\Desktop\\Запросы';
const MODELS_PATH = path.join(BASE_PATH, 'Модели поиска');

interface SearchModel {
  id: string;
  name: string;
  content: string;
}

// Создаем директорию если не существует
function ensureModelsDir() {
  if (!fs.existsSync(MODELS_PATH)) {
    fs.mkdirSync(MODELS_PATH, { recursive: true });
  }
}

export async function GET() {
  try {
    ensureModelsDir();

    const models: SearchModel[] = [];
    const files = fs.readdirSync(MODELS_PATH);

    for (const file of files) {
      if (!file.endsWith('.txt')) continue;
      
      const filePath = path.join(MODELS_PATH, file);
      const content = fs.readFileSync(filePath, 'utf-8');
      
      models.push({
        id: file,
        name: file.replace('.txt', ''),
        content: content.trim(),
      });
    }

    // Сортировка по имени
    models.sort((a, b) => a.name.localeCompare(b.name));

    return NextResponse.json(models);
  } catch (error) {
    console.error('Error reading models:', error);
    return NextResponse.json([]);
  }
}

// Создание новой модели
export async function POST(request: Request) {
  try {
    const { name, content } = await request.json();
    
    if (!name || typeof name !== 'string') {
      return NextResponse.json({ error: 'Name is required' }, { status: 400 });
    }

    ensureModelsDir();
    
    const fileName = `${name.trim()}.txt`;
    const filePath = path.join(MODELS_PATH, fileName);
    
    if (fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'Model already exists' }, { status: 409 });
    }
    
    fs.writeFileSync(filePath, content || '', 'utf-8');
    
    return NextResponse.json({
      id: fileName,
      name: name.trim(),
      content: content || '',
    });
  } catch (error) {
    console.error('Error creating model:', error);
    return NextResponse.json({ error: 'Failed to create model' }, { status: 500 });
  }
}

// Обновление модели (переименование или изменение контента)
export async function PUT(request: Request) {
  try {
    const { id, name, content } = await request.json();
    
    if (!id) {
      return NextResponse.json({ error: 'ID is required' }, { status: 400 });
    }

    const oldFilePath = path.join(MODELS_PATH, id);
    
    if (!fs.existsSync(oldFilePath)) {
      return NextResponse.json({ error: 'Model not found' }, { status: 404 });
    }
    
    // Если новое имя, переименовываем файл
    if (name) {
      const newFileName = `${name.trim()}.txt`;
      const newFilePath = path.join(MODELS_PATH, newFileName);
      
      if (newFileName !== id && fs.existsSync(newFilePath)) {
        return NextResponse.json({ error: 'Model with this name already exists' }, { status: 409 });
      }
      
      // Если есть контент - записываем
      const newContent = content !== undefined ? content : fs.readFileSync(oldFilePath, 'utf-8');
      
      // Удаляем старый файл и создаем новый
      if (newFileName !== id) {
        fs.unlinkSync(oldFilePath);
      }
      fs.writeFileSync(newFilePath, newContent, 'utf-8');
      
      return NextResponse.json({
        id: newFileName,
        name: name.trim(),
        content: newContent,
      });
    }
    
    // Просто обновляем контент
    if (content !== undefined) {
      fs.writeFileSync(oldFilePath, content, 'utf-8');
    }
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error updating model:', error);
    return NextResponse.json({ error: 'Failed to update model' }, { status: 500 });
  }
}

// Удаление модели
export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    
    if (!id) {
      return NextResponse.json({ error: 'ID is required' }, { status: 400 });
    }

    const filePath = path.join(MODELS_PATH, id);
    
    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'Model not found' }, { status: 404 });
    }
    
    fs.unlinkSync(filePath);
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting model:', error);
    return NextResponse.json({ error: 'Failed to delete model' }, { status: 500 });
  }
}
