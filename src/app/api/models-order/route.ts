import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

const BASE_PATH = 'C:\\Users\\a.nikolyuk\\Desktop\\Запросы';
const ORDER_FILE = path.join(BASE_PATH, 'models-order.json');

interface ModelsOrder {
  order: string[]; // массив ID моделей в нужном порядке
}

// Получить порядок моделей
export async function GET() {
  try {
    if (!fs.existsSync(ORDER_FILE)) {
      return NextResponse.json({ order: [] });
    }
    
    const content = fs.readFileSync(ORDER_FILE, 'utf-8');
    const data: ModelsOrder = JSON.parse(content);
    
    return NextResponse.json(data);
  } catch (error) {
    console.error('Error reading models order:', error);
    return NextResponse.json({ order: [] });
  }
}

// Сохранить порядок моделей
export async function POST(request: Request) {
  try {
    const { order } = await request.json();
    
    if (!Array.isArray(order)) {
      return NextResponse.json({ error: 'Order must be an array' }, { status: 400 });
    }
    
    const data: ModelsOrder = { order };
    fs.writeFileSync(ORDER_FILE, JSON.stringify(data, null, 2), 'utf-8');
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error saving models order:', error);
    return NextResponse.json({ error: 'Failed to save order' }, { status: 500 });
  }
}
