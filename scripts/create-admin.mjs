import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { seedDatabase, db, createUser, ORG_ID } from "../server/database.mjs";
import { hashPassword } from "../server/auth.mjs";

seedDatabase();
if (db.prepare("SELECT 1 FROM users WHERE organization_id=? LIMIT 1").get(ORG_ID)) {
  console.error("An account already exists. Additional accounts can be provisioned by an administrator through POST /api/admin/users.");
  process.exit(1);
}
const rl=createInterface({input:stdin,output:stdout});
try {
  const email=(await rl.question("Admin email: ")).trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Enter a valid email address.");
  rl.close();
  const password=await hiddenPassword("Admin password (12+ characters, upper/lowercase and number): ");
  const confirmation=await hiddenPassword("Confirm password: ");
  if (password!==confirmation) throw new Error("Passwords do not match.");
  const passwordHash=await hashPassword(password);
  createUser({email,passwordHash,role:"admin",profileId:"a1",name:"Workspace Administrator",organizationId:ORG_ID});
  console.log(`Administrator account created for ${email}.`);
} catch(error) {
  rl.close(); console.error(error.message); process.exitCode=1;
}

function hiddenPassword(prompt) {
  return new Promise((resolve,reject)=>{
    if (!stdin.isTTY || !stdin.setRawMode) {
      const input=createInterface({input:stdin,output:stdout});
      input.question(prompt,answer=>{input.close();resolve(answer);});
      return;
    }
    stdout.write(prompt); stdin.setRawMode(true); stdin.resume();
    let value="";
    const onData=(buffer)=>{
      for(const char of buffer.toString("utf8")){
        if(char==="\u0003"){stdin.setRawMode(false);stdin.off("data",onData);stdout.write("\n");reject(new Error("Cancelled."));return;}
        if(char==="\r"||char==="\n"){stdin.setRawMode(false);stdin.off("data",onData);stdout.write("\n");resolve(value);return;}
        if(char==="\u007f"||char==="\b") value=value.slice(0,-1); else value+=char;
      }
    };
    stdin.on("data",onData);
  });
}
