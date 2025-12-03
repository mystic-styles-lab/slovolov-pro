import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

const BASE_PATH = 'C:\\Users\\a.nikolyuk\\Desktop\\Запросы';

interface ClusterType {
  id: string;
  name: string;
  path: string;
}

interface Cluster {
  id: string;
  name: string;
  types: ClusterType[];
}

export async function GET() {
  try {
    const clusters: Cluster[] = [];
    
    // Ищем папки кластеров прямо в корне (Кластер 1, Кластер 2, etc.)
    const rootDirs = fs.readdirSync(BASE_PATH);
    
    for (const dir of rootDirs) {
      // Ищем только папки начинающиеся с "Кластер"
      if (!dir.startsWith('Кластер')) continue;
      
      const clusterPath = path.join(BASE_PATH, dir);
      if (!fs.statSync(clusterPath).isDirectory()) continue;

      const cluster: Cluster = {
        id: dir,
        name: dir,
        types: [],
      };

      // Читаем подкластеры (файлы без расширения или папки)
      const typeDirs = fs.readdirSync(clusterPath);
      for (const typeDir of typeDirs) {
        const typePath = path.join(clusterPath, typeDir);
        const stat = fs.statSync(typePath);
        
        // Принимаем и папки, и файлы
        if (stat.isDirectory()) {
          cluster.types.push({
            id: `${dir}/${typeDir}`,
            name: typeDir,
            path: typePath,
          });
        } else if (stat.isFile()) {
          // Файлы (без расширения или с расширением) как подкластеры
          // Убираем расширение для отображения
          const nameWithoutExt = path.parse(typeDir).name;
          cluster.types.push({
            id: `${dir}/${typeDir}`,
            name: nameWithoutExt || typeDir,
            path: typePath,
          });
        }
      }

      clusters.push(cluster);
    }

    // Сортировка по имени
    clusters.sort((a, b) => a.name.localeCompare(b.name, 'ru'));

    return NextResponse.json(clusters);
  } catch (error) {
    console.error('Error reading clusters:', error);
    return NextResponse.json([]);
  }
}

// Создание нового кластера или подкластера
export async function POST(request: Request) {
  try {
    const { name, parentClusterId } = await request.json();
    
    if (!name || typeof name !== 'string') {
      return NextResponse.json({ error: 'Name is required' }, { status: 400 });
    }

    if (parentClusterId) {
      // Создаём подкластер
      const clusterPath = path.join(BASE_PATH, parentClusterId);
      if (!fs.existsSync(clusterPath)) {
        return NextResponse.json({ error: 'Parent cluster not found' }, { status: 404 });
      }
      
      const subclusterPath = path.join(clusterPath, name);
      if (fs.existsSync(subclusterPath)) {
        return NextResponse.json({ error: 'Subcluster already exists' }, { status: 400 });
      }
      
      fs.mkdirSync(subclusterPath, { recursive: true });
      return NextResponse.json({ 
        id: `${parentClusterId}/${name}`,
        name,
        path: subclusterPath 
      });
    } else {
      // Создаём новый кластер
      const existingClusters = fs.readdirSync(BASE_PATH).filter(d => d.startsWith('Кластер'));
      const nextNum = existingClusters.length + 1;
      const clusterName = name.startsWith('Кластер') ? name : `Кластер ${nextNum} - ${name}`;
      
      const clusterPath = path.join(BASE_PATH, clusterName);
      if (fs.existsSync(clusterPath)) {
        return NextResponse.json({ error: 'Cluster already exists' }, { status: 400 });
      }
      
      fs.mkdirSync(clusterPath, { recursive: true });
      return NextResponse.json({ id: clusterName, name: clusterName, types: [] });
    }
  } catch (error) {
    console.error('Error creating cluster:', error);
    return NextResponse.json({ error: 'Failed to create cluster' }, { status: 500 });
  }
}

// Переименование кластера или подкластера
export async function PUT(request: Request) {
  try {
    const { id, newName, isSubcluster, parentClusterId } = await request.json();
    
    if (!id || !newName) {
      return NextResponse.json({ error: 'ID and new name are required' }, { status: 400 });
    }

    if (isSubcluster && parentClusterId) {
      // Переименование подкластера
      const oldPath = path.join(BASE_PATH, parentClusterId, id.split('/').pop()!);
      const newPath = path.join(BASE_PATH, parentClusterId, newName);
      
      if (!fs.existsSync(oldPath)) {
        return NextResponse.json({ error: 'Subcluster not found' }, { status: 404 });
      }
      
      fs.renameSync(oldPath, newPath);
      return NextResponse.json({ success: true, newId: `${parentClusterId}/${newName}` });
    } else {
      // Переименование кластера
      const oldPath = path.join(BASE_PATH, id);
      const newPath = path.join(BASE_PATH, newName);
      
      if (!fs.existsSync(oldPath)) {
        return NextResponse.json({ error: 'Cluster not found' }, { status: 404 });
      }
      
      fs.renameSync(oldPath, newPath);
      return NextResponse.json({ success: true, newId: newName });
    }
  } catch (error) {
    console.error('Error renaming cluster:', error);
    return NextResponse.json({ error: 'Failed to rename cluster' }, { status: 500 });
  }
}

// Удаление кластера или подкластера
export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const isSubcluster = searchParams.get('isSubcluster') === 'true';
    
    if (!id) {
      return NextResponse.json({ error: 'ID is required' }, { status: 400 });
    }

    let targetPath: string;
    if (isSubcluster) {
      targetPath = path.join(BASE_PATH, ...id.split('/'));
    } else {
      targetPath = path.join(BASE_PATH, id);
    }
    
    if (!fs.existsSync(targetPath)) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    
    fs.rmSync(targetPath, { recursive: true, force: true });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting cluster:', error);
    return NextResponse.json({ error: 'Failed to delete cluster' }, { status: 500 });
  }
}
