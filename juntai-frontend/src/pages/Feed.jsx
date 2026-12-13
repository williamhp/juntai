import { useEffect, useState } from 'react';
import { api } from '../services/api';
import PostCard from '../components/PostCard';
import Sidebar from '../components/Sidebar';

export default function Feed() {
    // Model local (Estado)
    const [posts, setPosts] = useState([]);

    // Controller (Buscando dados no backend)
    useEffect(() => {
        async function carregarPosts() {
            try {
                const response = await api.get('/posts'); // Chama o backend
                setPosts(response.data);
            } catch (error) {
                console.error("Erro ao carregar feed", error);
            }
        }
        carregarPosts();
    }, []);

    // View (Renderização)
    return (
        <div className="layout-principal">
            <Sidebar />
            <main className="feed-container">
                <h1>Seu Feed</h1>
                {posts.map(post => (
                    <PostCard key={post.id} dados={post} />
                ))}
            </main>
        </div>
    );
}