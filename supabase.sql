-- Custos Vôlei Flu 27/28 — estrutura do banco (rodar uma vez no SQL Editor do Supabase)

create table if not exists public.itens (
  id          text primary key default gen_random_uuid()::text,
  macro       text not null,
  subitem     text not null,
  detalhe     text default '',
  qtd         numeric,
  valor       numeric default 0,
  obs         text default '',
  cenario     text check (cenario in ('Hebraica','Tijuca')),
  ordem       double precision default extract(epoch from now()),
  autor       text,
  editado_por text,
  atualizado  timestamptz default now()
);

create table if not exists public.config (
  id      text primary key,
  cenario text check (cenario in ('Hebraica','Tijuca'))
);

alter table public.itens  enable row level security;
alter table public.config enable row level security;

-- Só quem está logado (usuários convidados) lê e grava
create policy "itens_logados"  on public.itens  for all to authenticated using (true) with check (true);
create policy "config_logados" on public.config for all to authenticated using (true) with check (true);

-- Atualização em tempo real entre aparelhos
alter publication supabase_realtime add table public.itens, public.config;

insert into public.config (id, cenario) values ('geral','Hebraica') on conflict do nothing;

-- Subitens iniciais (todos sem valor)
insert into public.itens (id, macro, subitem, ordem, cenario) values
('s01','Materiais de treino','Bolas de treino',1,null),
('s02','Materiais de treino','Redes, antenas e postes',2,null),
('s03','Materiais de treino','Coletes e uniformes de treino',3,null),
('s04','Materiais de treino','Carrinhos e sacolas de bolas',4,null),
('s05','Materiais de jogo','Uniformes de jogo',5,null),
('s06','Materiais de jogo','Bolas oficiais',6,null),
('s07','Materiais de jogo','Agasalhos e kit de viagem',7,null),
('s08','Materiais de pré-jogo','Kit de aquecimento',8,null),
('s09','Materiais de pré-jogo','Hidratação e suplementos',9,null),
('s10','Materiais de pré-jogo','Fitas e bandagens',10,null),
('s11','Pré-temporada','Exames médicos de admissão',11,null),
('s12','Pré-temporada','Avaliações físicas',12,null),
('s13','Pré-temporada','Intertemporada (hospedagem e alimentação)',13,null),
('s14','Pré-temporada','Amistosos e torneio preparatório',14,null),
('pj-hebraica-01','Custo de produção de jogos','Aluguel ginásio',1500,'Hebraica'),
('pj-hebraica-02','Custo de produção de jogos','Segurança',1501,'Hebraica'),
('pj-hebraica-03','Custo de produção de jogos','Instalação de piso',1502,'Hebraica'),
('pj-hebraica-04','Custo de produção de jogos','Estacionamento',1503,'Hebraica'),
('pj-hebraica-05','Custo de produção de jogos','Gerador',1504,'Hebraica'),
('pj-hebraica-06','Custo de produção de jogos','Operador de trânsito',1505,'Hebraica'),
('pj-hebraica-07','Custo de produção de jogos','Ambulância',1506,'Hebraica'),
('pj-hebraica-08','Custo de produção de jogos','Locutor',1507,'Hebraica'),
('pj-hebraica-09','Custo de produção de jogos','Sonorização',1508,'Hebraica'),
('pj-hebraica-10','Custo de produção de jogos','Boleiros',1509,'Hebraica'),
('pj-hebraica-11','Custo de produção de jogos','Telão',1510,'Hebraica'),
('pj-hebraica-12','Custo de produção de jogos','Adesivos',1510.5,'Hebraica'),
('pj-tijuca-01','Custo de produção de jogos','Aluguel ginásio',1511,'Tijuca'),
('pj-tijuca-02','Custo de produção de jogos','Segurança',1512,'Tijuca'),
('pj-tijuca-03','Custo de produção de jogos','Instalação de piso',1513,'Tijuca'),
('pj-tijuca-04','Custo de produção de jogos','Estacionamento',1514,'Tijuca'),
('pj-tijuca-05','Custo de produção de jogos','Gerador',1515,'Tijuca'),
('pj-tijuca-06','Custo de produção de jogos','Operador de trânsito',1516,'Tijuca'),
('pj-tijuca-07','Custo de produção de jogos','Ambulância',1517,'Tijuca'),
('pj-tijuca-08','Custo de produção de jogos','Locutor',1518,'Tijuca'),
('pj-tijuca-09','Custo de produção de jogos','Sonorização',1519,'Tijuca'),
('pj-tijuca-10','Custo de produção de jogos','Boleiros',1520,'Tijuca'),
('pj-tijuca-11','Custo de produção de jogos','Telão',1521,'Tijuca'),
('pj-tijuca-12','Custo de produção de jogos','Adesivos',1521.5,'Tijuca'),
('s20','Custo de viagens','Passagens aéreas',20,null),
('s21','Custo de viagens','Hospedagem',21,null),
('s22','Custo de viagens','Alimentação em viagem',22,null),
('s23','Custo de viagens','Transporte terrestre',23,null),
('s24','Salários elenco','Salários das atletas',24,null),
('s25','Salários elenco','Luvas e bônus',25,null),
('s26','Salários elenco','Encargos / direitos de imagem',26,null),
('s27','Salários CT','Salários da comissão técnica',27,null),
('s28','Salários CT','Encargos',28,null),
('s29','Equipamentos área médica','Maca e mobiliário',29,null),
('s30','Equipamentos área médica','Eletroterapia e crioterapia',30,null),
('s31','Equipamentos área médica','Kit de primeiros socorros',31,null),
('s32','Equipamentos área médica','Material de fisioterapia',32,null),
('s40','Equipamentos de fisioterapia','Aparelhos (eletroterapia, ultrassom, laser)',40,null),
('s41','Equipamentos de fisioterapia','Recovery (botas de compressão, crioterapia)',41,null),
('s42','Equipamentos de fisioterapia','Acessórios de reabilitação',42,null),
('s33','Equipamentos preparação física','Pesos, anilhas e barras',33,null),
('s34','Equipamentos preparação física','Elásticos e acessórios',34,null),
('s35','Equipamentos preparação física','Caixas de salto e plataformas',35,null),
('s36','Equipamentos preparação física','Monitoramento (GPS / frequência cardíaca)',36,null),
('s50','Assinaturas de apps','Análise de vídeo e scout',50,null),
('s51','Assinaturas de apps','Monitoramento físico e de carga',51,null),
('s52','Assinaturas de apps','Gestão, comunicação e outros',52,null)
on conflict (id) do nothing;
