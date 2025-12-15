import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctcvvjkjkxhwtqfjgavh.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3Z2amtqa3hod3RxZmpnYXZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjU3OTgzMTYsImV4cCI6MjA4MTM3NDMxNn0.nnYKSkstRN9qfgDs6NwazEp1ZQVCm2JVMAes169bYWk';

export const supabase = createClient(supabaseUrl, supabaseKey);