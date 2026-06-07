const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

console.log("Frontend URL loaded:", supabaseUrl);
console.log("Frontend Anon Key loaded:", supabaseAnonKey ? supabaseAnonKey.substring(0, 15) + "..." : "MISSING");

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function testAuth() {
  console.log("Testing signInWithPassword()...");
  const { data, error } = await supabase.auth.signInWithPassword({
    email: 'test@example.com',
    password: 'dummy_password'
  });

  if (error) {
    if (error.message.includes("Invalid API key")) {
      console.error("FAIL: Invalid API key error detected!");
      process.exit(1);
    } else {
      console.log("SUCCESS: Connection established. Auth rejected credentials as expected (not an API key error):", error.message);
    }
  } else {
    console.log("SUCCESS: Authenticated!");
  }
}

testAuth();
