-- =====================================================================
-- Painel de Custos · Vôlei Feminino Fluminense 2027/28
-- Rode este arquivo INTEIRO no Supabase: SQL Editor > New query > colar > Run
-- =====================================================================

-- 1. Perfis (quem pode entrar e o que pode fazer)
create table if not exists public.perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null default '',
  email text,
  papel text not null default 'pendente' check (papel in ('pendente','leitor','editor','admin')),
  criado_em timestamptz not null default now()
);

-- 2. Documentos do app (subitens de custo, configuração)
create table if not exists public.docs (
  colecao text not null,
  id text not null,
  data jsonb not null,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid(),
  primary key (colecao, id)
);
alter table public.docs replica identity full;

-- 3. Funções de permissão
create or replace function public.meu_papel() returns text
language sql stable security definer set search_path = public as $$
  select papel from public.perfis where id = auth.uid()
$$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_papel() = 'admin', false)
$$;
create or replace function public.pode_ler() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_papel() in ('leitor','editor','admin'), false)
$$;
create or replace function public.pode_escrever() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_papel() in ('editor','admin'), false)
$$;

-- 4. Perfil criado automaticamente quando alguém cria conta
create or replace function public.novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (id, nome, email, papel)
  values (new.id,
          coalesce(nullif(new.raw_user_meta_data->>'nome',''), split_part(new.email,'@',1)),
          new.email,
          case when lower(new.email) in ('marcello@maxilofacial.com.br','montysumabarros@gmail.com','rafael.rodriguez@fluminense.com.br','marcelo.freitas@fluminense.com.br') then 'admin' else 'pendente' end)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario after insert on auth.users
for each row execute function public.novo_usuario();

-- perfis de contas que já existiam antes deste script
insert into public.perfis (id, nome, email, papel)
select u.id, coalesce(nullif(u.raw_user_meta_data->>'nome',''), split_part(u.email,'@',1)), u.email,
       case when lower(u.email) = 'marcello@maxilofacial.com.br' then 'admin' else 'pendente' end
from auth.users u on conflict (id) do nothing;

-- 5. Regras de segurança (RLS)
alter table public.perfis enable row level security;
alter table public.docs enable row level security;

drop policy if exists "perfis: ver o proprio" on public.perfis;
create policy "perfis: ver o proprio" on public.perfis for select to authenticated using (id = auth.uid() or public.pode_ler());
drop policy if exists "perfis: admin altera" on public.perfis;
create policy "perfis: admin altera" on public.perfis for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "docs: ler" on public.docs;
create policy "docs: ler" on public.docs for select to authenticated using (public.pode_ler());
drop policy if exists "docs: incluir" on public.docs;
create policy "docs: incluir" on public.docs for insert to authenticated with check (public.pode_escrever());
drop policy if exists "docs: alterar" on public.docs;
create policy "docs: alterar" on public.docs for update to authenticated using (public.pode_escrever()) with check (public.pode_escrever());
drop policy if exists "docs: excluir" on public.docs;
create policy "docs: excluir" on public.docs for delete to authenticated using (public.pode_escrever());

-- 6. Atualização em tempo real
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;


-- Libera as tabelas para o app (projetos novos podem vir sem essa liberação)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.docs to authenticated;
grant select, update on public.perfis to authenticated;
grant execute on function public.meu_papel(), public.is_admin(), public.pode_ler(), public.pode_escrever() to authenticated;

-- 7. Dados atuais do painel
insert into public.docs (colecao, id, data) values ('config','geral','{"cenario":"Hebraica"}') on conflict do nothing;
insert into public.docs (colecao, id, data)
select 'itens', v.id, jsonb_build_object('macro',(array['Materiais de treino','Materiais de jogo','Materiais de pré-jogo','Pré-temporada','Custo de produção de jogos','Custo de viagens','Salários elenco','Salários CT','Equipamentos área médica','Equipamentos preparação física'])[v.m],'cenario',v.c,'subitem',v.s,'detalhe','','qtd',null,'valor',0,'obs','','ordem',v.o)
from (values
('s01',1,null,'Bolas de treino',1),
('s02',1,null,'Redes, antenas e postes',2),
('s03',1,null,'Coletes e uniformes de treino',3),
('s04',1,null,'Carrinhos e sacolas de bolas',4),
('s05',2,null,'Uniformes de jogo',5),
('s06',2,null,'Bolas oficiais',6),
('s07',2,null,'Agasalhos e kit de viagem',7),
('s08',3,null,'Kit de aquecimento',8),
('s09',3,null,'Hidratação e suplementos',9),
('s10',3,null,'Fitas e bandagens',10),
('s11',4,null,'Exames médicos de admissão',11),
('s12',4,null,'Avaliações físicas',12),
('s13',4,null,'Intertemporada (hospedagem e alimentação)',13),
('s14',4,null,'Amistosos e torneio preparatório',14),
('s20',6,null,'Passagens aéreas',20),
('s21',6,null,'Hospedagem',21),
('s22',6,null,'Alimentação em viagem',22),
('s23',6,null,'Transporte terrestre',23),
('s29',9,null,'Maca e mobiliário',29),
('s30',9,null,'Eletroterapia e crioterapia',30),
('s31',9,null,'Kit de primeiros socorros',31),
('s32',9,null,'Material de fisioterapia',32),
('s33',10,null,'Pesos, anilhas e barras',33),
('s34',10,null,'Elásticos e acessórios',34),
('s35',10,null,'Caixas de salto e plataformas',35),
('s36',10,null,'Monitoramento (GPS / frequência cardíaca)',36),
('pj-fixo-01',5,null,'Piso',1400),
('pj-fixo-02',5,null,'Bancos de reserva',1401),
('pj-fixo-03',5,null,'Telão de LED',1402),
('pj-fixo-04',5,null,'Placas publicitárias de LED',1403),
('pj-fixo-05',5,null,'Adesivos e lonas publicitárias',1404),
('pj-hebraica-01',5,'Hebraica','Aluguel ginásio',1500),
('pj-hebraica-02',5,'Hebraica','Segurança',1501),
('pj-hebraica-03',5,'Hebraica','Instalação de piso',1502),
('pj-hebraica-04',5,'Hebraica','Estacionamento',1503),
('pj-hebraica-05',5,'Hebraica','Gerador',1504),
('pj-hebraica-06',5,'Hebraica','Operador de trânsito',1505),
('pj-hebraica-07',5,'Hebraica','Ambulância',1506),
('pj-hebraica-08',5,'Hebraica','Locutor',1507),
('pj-hebraica-09',5,'Hebraica','Sonorização',1508),
('pj-hebraica-10',5,'Hebraica','Boleiros',1509),
('pj-hebraica-11',5,'Hebraica','Telão',1510),
('pj-tijuca-01',5,'Tijuca','Aluguel ginásio',1511),
('pj-tijuca-02',5,'Tijuca','Segurança',1512),
('pj-tijuca-03',5,'Tijuca','Instalação de piso',1513),
('pj-tijuca-04',5,'Tijuca','Estacionamento',1514),
('pj-tijuca-05',5,'Tijuca','Gerador',1515),
('pj-tijuca-06',5,'Tijuca','Operador de trânsito',1516),
('pj-tijuca-07',5,'Tijuca','Ambulância',1517),
('pj-tijuca-08',5,'Tijuca','Locutor',1518),
('pj-tijuca-09',5,'Tijuca','Sonorização',1519),
('pj-tijuca-10',5,'Tijuca','Boleiros',1520),
('pj-tijuca-11',5,'Tijuca','Telão',1521),
('pj-hebraica-12',5,'Hebraica','Adesivos',1510.5),
('pj-tijuca-12',5,'Tijuca','Adesivos',1521.5),
('pt-01',4,null,'Exames LPH',1100),
('pt-02',4,null,'Manguitos',1101),
('pt-03',4,null,'Torneio amistoso 1',1102),
('pt-04',4,null,'Torneio amistoso 2',1103),
('pt-05',4,null,'Torneio amistoso 3',1104),
('pt-06',4,null,'Convidado jogos treino',1105)
) as v(id,m,c,s,o)
on conflict (colecao, id) do nothing;

-- 7. Link de convites (atletas e CT, sem login)
-- e enviar os próprios convidados, que ficam vinculados a ele(a). Não pede login nem senha:
-- a pessoa escolhe o próprio nome na lista e confirma com a data de nascimento.

drop function if exists public.convite_identificar(text,text);
drop function if exists public.convite_enviar(text,text,text,jsonb);
drop function if exists public.convite_pessoa(text,text);

create or replace function public.convite_pessoa(p_pid text, p_nasc text)
returns table (pid text, nome text, tipo text)
language plpgsql stable security definer set search_path = public as $$
begin
  return query
    select x.id,
           coalesce(nullif(x.data->>'apelido',''), x.data->>'subitem'),
           case when x.data->>'macro' = 'Salários elenco' then 'Atleta' else 'Comissão técnica' end
    from public.docs x
    where x.colecao = 'itens' and x.id = p_pid
      and x.data->>'macro' in ('Salários elenco','Salários CT')
      and (coalesce(x.data->>'nascimento','') = '' or x.data->>'nascimento' = coalesce(p_nasc,''))
    limit 1;
end $$;

create or replace function public.convite_nomes()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', x.id,
           'nome', x.data->>'subitem',
           'apelido', coalesce(x.data->>'apelido',''),
           'camisa', coalesce(x.data->>'camisa',''),
           'tipo', case when x.data->>'macro' = 'Salários elenco' then 'Atleta' else 'Comissão técnica' end)
         order by x.data->>'macro' desc, nullif(x.data->>'camisa','')::int nulls last, x.data->>'subitem'), '[]'::jsonb)
  from public.docs x
  where x.colecao = 'itens' and x.data->>'macro' in ('Salários elenco','Salários CT')
    and (select coalesce((data->>'aberto')::boolean,false) from public.docs where colecao='config' and id='convite_link')
$$;

revoke all on function public.convite_pessoa(text,text) from public, anon, authenticated;

create or replace function public.convite_jogos()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select data->'jogos' from public.docs
                   where colecao = 'config' and id = 'convite_link'
                     and coalesce((data->>'aberto')::boolean, false)), '[]'::jsonb)
$$;

create or replace function public.convite_identificar(p_pid text, p_nasc text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r record; j jsonb := '[]'::jsonb; g jsonb; usados int;
begin
  select * into r from public.convite_pessoa(p_pid, p_nasc);
  if r.pid is null then return null; end if;
  for g in select * from jsonb_array_elements(public.convite_jogos()) loop
    select count(*) into usados from public.docs
      where colecao = 'convites' and data->>'vinculoId' = r.pid and data->>'jogoChave' = g->>'chave';
    j := j || jsonb_build_array(g || jsonb_build_object('usados', usados));
  end loop;
  return jsonb_build_object('nome', split_part(r.nome,' ',1) || case when position(' ' in r.nome) > 0 then ' ' || split_part(r.nome,' ',2) else '' end,
                            'tipo', r.tipo, 'jogos', j);
end $$;

create or replace function public.convite_enviar(p_pid text, p_nasc text, p_jogo text, p_convidados jsonb)
returns int language plpgsql volatile security definer set search_path = public as $$
declare r record; jogo jsonb; g jsonb; n int := 0; usados int; lim int;
begin
  select * into r from public.convite_pessoa(p_pid, p_nasc);
  if r.pid is null then raise exception 'IDENTIFICACAO'; end if;
  select j into jogo from jsonb_array_elements(public.convite_jogos()) j where j->>'chave' = p_jogo limit 1;
  if jogo is null then raise exception 'JOGO_FECHADO'; end if;
  if jsonb_typeof(p_convidados) <> 'array' or jsonb_array_length(p_convidados) < 1 or jsonb_array_length(p_convidados) > 30 then raise exception 'LISTA'; end if;
  lim := coalesce(nullif(jogo->>'limite','')::int, 4);
  select count(*) into usados from public.docs where colecao = 'convites' and data->>'vinculoId' = r.pid and data->>'jogoChave' = p_jogo;
  if usados + jsonb_array_length(p_convidados) > lim then raise exception 'LIMITE'; end if;
  for g in select * from jsonb_array_elements(p_convidados) loop
    if length(trim(coalesce(g->>'nome',''))) < 3 then continue; end if;
    insert into public.docs (colecao, id, data, atualizado_por) values ('convites', gen_random_uuid()::text, jsonb_build_object(
      'mando', jogo->>'mando', 'rodada', nullif(jogo->>'rodada','')::int, 'turno', jogo->>'turno', 'adversario', jogo->>'adversario',
      'local', jogo->>'local', 'cidade', jogo->>'cidade', 'data', jogo->>'data', 'hora', jogo->>'hora', 'jogoChave', p_jogo,
      'nome', left(trim(g->>'nome'),120), 'documento', left(case when coalesce(g->>'cpf','') ~ '[A-Za-z]' then upper(trim(g->>'cpf')) else regexp_replace(coalesce(g->>'cpf',''),'\D','','g') end,30),
      'telefone', left(trim(coalesce(g->>'telefone','')),30), 'email', left(lower(trim(coalesce(g->>'email',''))),120),
      'qtd', 1, 'categoria', case when r.tipo = 'Atleta' then 'Convidado de atleta' else 'Convidado da CT' end,
      'convidadoPor', r.nome, 'vinculoId', r.pid, 'vinculoTipo', r.tipo,
      'situacao', 'Pré-cadastrado', 'origem', 'link',
      'criadoEm', to_char(now() at time zone 'utc','YYYY-MM-DD"T"HH24:MI:SS"Z"')), null);
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.convite_jogos() from public;
revoke all on function public.convite_nomes() from public;
grant execute on function public.convite_nomes() to anon, authenticated;
revoke all on function public.convite_identificar(text,text) from public;
revoke all on function public.convite_enviar(text,text,text,jsonb) from public;
grant execute on function public.convite_jogos() to anon, authenticated;
grant execute on function public.convite_identificar(text,text) to anon, authenticated;
grant execute on function public.convite_enviar(text,text,text,jsonb) to anon, authenticated;

-- 8. Anexos das despesas (nota fiscal eletrônica e comprovante de pagamento)
-- Bucket privado "midias": só quem tem acesso ao painel vê; editores e admins enviam e removem.
insert into storage.buckets (id, name, public, file_size_limit)
values ('midias', 'midias', false, 20971520)
on conflict (id) do update set public = false, file_size_limit = 20971520;

drop policy if exists "midias: ler" on storage.objects;
create policy "midias: ler" on storage.objects for select to authenticated
  using (bucket_id = 'midias' and public.pode_ler());
drop policy if exists "midias: enviar" on storage.objects;
create policy "midias: enviar" on storage.objects for insert to authenticated
  with check (bucket_id = 'midias' and public.pode_escrever());
drop policy if exists "midias: remover" on storage.objects;
create policy "midias: remover" on storage.objects for delete to authenticated
  using (bucket_id = 'midias' and public.pode_escrever());
