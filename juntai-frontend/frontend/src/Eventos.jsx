const eventos = [
  { id: 1, data: '15 ABR', titulo: 'Happy Hour Juntai', local: 'Bar do Zé - 18:30', cor: '#db2777' },
  { id: 2, data: '18 ABR', titulo: 'Workshop de Fotografia', local: 'Campus Central - 14:00', cor: '#4f46e5' },
  { id: 3, data: '22 ABR', titulo: 'Feira de Tecnologia', local: 'Auditório - 09:00', cor: '#059669' },
];

export default function Eventos() {
  return (
    <div>
      <h2 style={{ marginBottom: '20px' }}>Próximos Eventos</h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
        {eventos.map(evento => (
          <div key={evento.id} style={{ background: '#fff', padding: '20px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '20px' }}>
            <div style={{ background: evento.cor, color: '#fff', padding: '10px 15px', borderRadius: '8px', textAlign: 'center', fontWeight: 'bold' }}>
              {evento.data.split(' ')[0]}<br/><span style={{ fontSize: '12px' }}>{evento.data.split(' ')[1]}</span>
            </div>
            <div style={{ flex: 1 }}>
              <h3>{evento.titulo}</h3>
              <p style={{ color: '#666' }}>📍 {evento.local}</p>
            </div>
            <button style={{ background: '#032363', color: '#fff', border: 'none', padding: '10px 20px', borderRadius: '8px', cursor: 'pointer' }}>Participar</button>
          </div>
        ))}
      </div>
    </div>
  );
}