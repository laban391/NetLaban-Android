-- NetLaban community reviews and replies
-- Run once in Supabase Dashboard > SQL Editor.
create table if not exists public.movie_reviews (
  id uuid primary key default gen_random_uuid(),
  movie_id text not null,
  media_type text not null check (media_type in ('movie','tv')),
  movie_title text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  user_name text not null default 'NetLaban viewer',
  body text not null check (char_length(body) between 1 and 1200),
  parent_id uuid null references public.movie_reviews(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists movie_reviews_title_created_idx
  on public.movie_reviews (movie_id, media_type, created_at);

create index if not exists movie_reviews_parent_idx
  on public.movie_reviews (parent_id);

alter table public.movie_reviews enable row level security;

drop policy if exists "Authenticated users can read reviews" on public.movie_reviews;
create policy "Authenticated users can read reviews"
  on public.movie_reviews for select to authenticated using (true);

drop policy if exists "Users can post as themselves" on public.movie_reviews;
create policy "Users can post as themselves"
  on public.movie_reviews for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can edit their own reviews" on public.movie_reviews;
create policy "Users can edit their own reviews"
  on public.movie_reviews for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own reviews" on public.movie_reviews;
create policy "Users can delete their own reviews"
  on public.movie_reviews for delete to authenticated using (auth.uid() = user_id);

-- Enable live updates if the table is not already in the Supabase Realtime publication.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'movie_reviews'
  ) then
    alter publication supabase_realtime add table public.movie_reviews;
  end if;
end $$;
