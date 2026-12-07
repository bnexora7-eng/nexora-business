import React, { useEffect, useState } from "react";
import { Text, TextInput, TouchableOpacity, View } from "react-native";
import * as SecureStore from "expo-secure-store";
import { apiRequest } from "./api";
const C={bg:"#08111F",panel:"#111E30",line:"#263A53",text:"#F3F7FC",muted:"#91A4BA",cyan:"#4b8dff"};
const s={card:{backgroundColor:C.panel,borderWidth:1,borderColor:C.line,borderRadius:16,padding:16,marginBottom:14},title:{fontSize:20,fontWeight:"800" as const,color:C.text,marginBottom:8},text:{fontSize:13,lineHeight:20,color:C.muted},label:{fontSize:10,fontWeight:"800" as const,color:C.muted,marginTop:12,marginBottom:6},input:{backgroundColor:C.bg,borderWidth:1,borderColor:C.line,borderRadius:9,padding:12,color:C.text},button:{backgroundColor:C.cyan,borderRadius:10,padding:14,alignItems:"center" as const,marginTop:12},buttonText:{fontSize:12,fontWeight:"900" as const,color:C.bg},note:{fontSize:12,color:C.cyan,marginTop:10,lineHeight:18}};
export default function BusinessStudio({signedIn}:{signedIn:boolean}){
 const [tool,setTool]=useState<"planner"|"swot"|"tasks">("planner");
 const [doneTasks,setDoneTasks]=useState<number[]>([]);
 const [name,setName]=useState("ALPINOSS");
 const [tagline,setTagline]=useState("");
 const [industry,setIndustry]=useState("");
 const [customer,setCustomer]=useState("");
 const [problem,setProblem]=useState("");
 const [offer,setOffer]=useState("");
 const [budget,setBudget]=useState("0");
 const [days,setDays]=useState("30");
 const [strengths,setStrengths]=useState("");
 const [weaknesses,setWeaknesses]=useState("");
 const [opportunities,setOpportunities]=useState("");
 const [threats,setThreats]=useState("");
 const [plan,setPlan]=useState("");
 const [notes,setNotes]=useState("");
 const [message,setMessage]=useState("");
 const [projects,setProjects]=useState<any[]>([]);
 const [selectedProjectId,setSelectedProjectId]=useState("");
 const [projectName,setProjectName]=useState("");
 const [projectDescription,setProjectDescription]=useState("");
 const [projectStage,setProjectStage]=useState("idea");
 const [projectTasks,setProjectTasks]=useState<any[]>([]);
 const [nextAction,setNextAction]=useState<any>(null);
 const [newTaskTitle,setNewTaskTitle]=useState("");
 const [projectBusy,setProjectBusy]=useState(false);
 const [busy,setBusy]=useState(false);
 const [aiBusy,setAiBusy]=useState(false);
 const [aiPlan,setAiPlan]=useState("");
 const [aiAvailable,setAiAvailable]=useState(false);
 const [aiStatusChecked,setAiStatusChecked]=useState(false);
 useEffect(()=>{let active=true;(async()=>{try{const {ok,data}=await apiRequest("/health",{},12000);if(active)setAiAvailable(ok&&data?.ai?.enabled===true);}catch{}finally{if(active)setAiStatusChecked(true);}})();return()=>{active=false;};},[]);
 useEffect(()=>{if(!signedIn)return;let active=true;(async()=>{try{const token=await SecureStore.getItemAsync("nexora_session");if(!token)throw new Error("Your session has expired. Sign in again.");const {ok,data:d}=await apiRequest("/v1/business/workspace",{headers:{Authorization:"Bearer "+token}});if(!ok)throw new Error(d.error||"Could not load workspace");if(!active)return;setName(d.workspace.business_name||"ALPINOSS");setTagline(d.workspace.tagline||"");setNotes(d.workspace.goals||"");}catch(e){if(active)setMessage(e instanceof Error?e.message:"Could not load saved workspace.");}})();return()=>{active=false;};},[signedIn]);
 useEffect(()=>{if(!signedIn)return;let active=true;(async()=>{try{const token=await SecureStore.getItemAsync("nexora_session");if(!token)throw new Error("Your session has expired. Sign in again.");const {ok,data:d}=await apiRequest("/v1/projects",{headers:{Authorization:"Bearer "+token}});if(!ok)throw new Error(d.error||"Could not load projects");if(!active)return;const rows=Array.isArray(d.projects)?d.projects:[];setProjects(rows);setSelectedProjectId(current=>rows.some((p:any)=>p.id===current)?current:(rows[0]?.id||""));}catch(e){if(active)setMessage(e instanceof Error?e.message:"Could not load projects.");}})();return()=>{active=false;};},[signedIn]);
 useEffect(()=>{if(!signedIn||!selectedProjectId){setNextAction(null);return;}let active=true;setNextAction(null);(async()=>{try{const token=await SecureStore.getItemAsync("nexora_session");if(!token)throw new Error("Your session has expired. Sign in again.");const {ok,data:d}=await apiRequest("/v1/projects/"+encodeURIComponent(selectedProjectId),{headers:{Authorization:"Bearer "+token}});if(!ok)throw new Error(d.error||"Could not load project");if(!active)return;setProjectName(d.project.name||"");setProjectDescription(d.project.description||"");setProjectStage(d.project.stage||"idea");setProjectTasks(Array.isArray(d.tasks)?d.tasks:[]);const {ok:nextOk,data:next}=await apiRequest("/v1/projects/"+encodeURIComponent(selectedProjectId)+"/next-action",{headers:{Authorization:"Bearer "+token}});if(active)setNextAction(nextOk?next:null);}catch(e){if(active)setMessage(e instanceof Error?e.message:"Could not load selected project.");}})();return()=>{active=false;};},[signedIn,selectedProjectId]);
 const refreshProjectGuidance=async(projectId:string,token:string)=>{const {ok,data}=await apiRequest("/v1/projects/"+encodeURIComponent(projectId)+"/next-action",{headers:{Authorization:"Bearer "+token}});if(ok)setNextAction(data);};
 const field=(label:string,value:string,set:(v:string)=>void,placeholder:string,multiline=false)=><><Text style={s.label}>{label}</Text><TextInput value={value} onChangeText={set} placeholder={placeholder} placeholderTextColor={C.muted} multiline={multiline} style={[s.input,multiline?{minHeight:82,textAlignVertical:"top" as const}:{}]}/></>;
 const createProject=async()=>{
  if(!signedIn){setMessage("Sign in before creating a project.");return;}
  if(!projectName.trim()){setMessage("Enter a project name first.");return;}
  setProjectBusy(true);
  try{const token=await SecureStore.getItemAsync("nexora_session");if(!token)throw new Error("Your session has expired. Sign in again.");const {ok,data:d}=await apiRequest("/v1/projects",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({name:projectName.trim(),description:projectDescription,stage:projectStage})});if(!ok)throw new Error(d.error||"Could not create project");setProjects(current=>[d.project,...current]);setSelectedProjectId(d.project.id);setProjectTasks([]);setMessage("Project created and saved.");}
  catch(e){setMessage(e instanceof Error?e.message:"Could not create project.");}finally{setProjectBusy(false);}
 };
 const saveProject=async()=>{
  if(!signedIn||!selectedProjectId){setMessage("Select a project before saving.");return;}
  setProjectBusy(true);
  try{const token=await SecureStore.getItemAsync("nexora_session");if(!token)throw new Error("Your session has expired. Sign in again.");const {ok,data:d}=await apiRequest("/v1/projects/"+encodeURIComponent(selectedProjectId),{method:"PATCH",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({name:projectName.trim(),description:projectDescription,stage:projectStage})});if(!ok)throw new Error(d.error||"Could not save project");setProjects(current=>current.map(p=>p.id===selectedProjectId?d.project:p));await refreshProjectGuidance(selectedProjectId,token);setMessage("Project saved.");}
  catch(e){setMessage(e instanceof Error?e.message:"Could not save project.");}finally{setProjectBusy(false);}
 };
 const addRecommendedTask=async()=>{
  const action=nextAction?.action;
  if(!signedIn||!selectedProjectId||!action||["complete_existing_task","resolve_blocked_task"].includes(action.code))return;
  setProjectBusy(true);
  try{const token=await SecureStore.getItemAsync("nexora_session");if(!token)throw new Error("Your session has expired. Sign in again.");const {ok,data:d}=await apiRequest("/v1/projects/"+encodeURIComponent(selectedProjectId)+"/tasks",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({title:action.title||"Complete recommended next step",description:[action.reason,action.suggested_task?"Suggested activity: "+action.suggested_task:"",action.expected_outcome?"Expected result: "+action.expected_outcome:""].filter(Boolean).join("\n\n").slice(0,5000),priority:"medium"})});if(!ok)throw new Error(d.error||"Could not add recommended task");setProjectTasks(current=>[...current,d.task]);await refreshProjectGuidance(selectedProjectId,token);setMessage("Recommended step added to your project tasks.");}
  catch(e){setMessage(e instanceof Error?e.message:"Could not add recommended task.");}finally{setProjectBusy(false);}
 };
 const addProjectTask=async()=>{
  if(!signedIn||!selectedProjectId){setMessage("Select a project before adding a task.");return;}
  if(!newTaskTitle.trim()){setMessage("Enter a task first.");return;}
  setProjectBusy(true);
  try{const token=await SecureStore.getItemAsync("nexora_session");if(!token)throw new Error("Your session has expired. Sign in again.");const {ok,data:d}=await apiRequest("/v1/projects/"+encodeURIComponent(selectedProjectId)+"/tasks",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({title:newTaskTitle.trim()})});if(!ok)throw new Error(d.error||"Could not save task");setProjectTasks(current=>[...current,d.task]);await refreshProjectGuidance(selectedProjectId,token);setNewTaskTitle("");setMessage("Task saved.");}
  catch(e){setMessage(e instanceof Error?e.message:"Could not save task.");}finally{setProjectBusy(false);}
 };
 const toggleProjectTask=async(task:any)=>{
  if(!selectedProjectId)return;
  try{const token=await SecureStore.getItemAsync("nexora_session");if(!token)throw new Error("Your session has expired. Sign in again.");const {ok,data:d}=await apiRequest("/v1/projects/"+encodeURIComponent(selectedProjectId)+"/tasks/"+encodeURIComponent(task.id),{method:"PATCH",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({status:task.status==="done"?"todo":"done"})});if(!ok)throw new Error(d.error||"Could not update task");setProjectTasks(current=>current.map(t=>t.id===task.id?d.task:t));await refreshProjectGuidance(selectedProjectId,token);}
  catch(e){setMessage(e instanceof Error?e.message:"Could not update task.");}
 };
 const makePlan=()=>{
  const d=Math.max(7,Math.min(365,Number(days)||30));
  const money=Math.max(0,Number(budget.replace(",","."))||0);
  const p=[name.toUpperCase()+" — "+d+" DAY BUSINESS ACTION PLAN","Market: "+(industry||"Define your market"),"Target customer: "+(customer||"Define one customer group"),"Customer problem: "+(problem||"Validate one urgent problem"),"Proposed offer: "+(offer||"Define a clear outcome"),"Starting budget: €"+money.toFixed(2),"","PHASE 1 — VALIDATE (first "+Math.round(d*.2)+" days)","• Identify 5–10 potential customers and interview them online.","• Review 5 competing offers, prices and customer reviews.","• Confirm that the problem is frequent and worth paying to solve.","","PHASE 2 — PACKAGE THE OFFER (to day "+Math.round(d*.45)+")","• Define deliverables, price, turnaround and support boundaries.","• Create one clear offer page and a simple contact process.","• Prepare a sample or demonstration without overspending.","","PHASE 3 — PILOT (to day "+Math.round(d*.75)+")","• Contact qualified prospects and track replies.","• Deliver a small pilot; collect feedback and measure time/cost.","• Refine the offer based on evidence.","","PHASE 4 — IMPROVE (to day "+d+")","• Compare leads, conversion, revenue and delivery cost.","• Keep what works; remove friction; decide whether to scale.","","CORE METRICS","• Customer conversations • Qualified leads • Paid pilots • Revenue • Delivery margin • Satisfaction","","FIRST ACTION: write a one-sentence offer and validate it with five potential customers."].join("\n");
  setPlan(p);setNotes(p);setMessage("Plan prepared from your answers. Review it and save it to your account.");
 };
 const generateWithAI=async()=>{
  if(!signedIn){setMessage("Sign in in Profile before using AI planning.");return;}
  if(!aiAvailable){setMessage("AI planning is not enabled on the ALPINOSS server yet. Manual planning and workspace saving remain available.");return;}
  if(!industry.trim()&&!problem.trim()&&!offer.trim()){setMessage("Add an industry, customer problem or offer first.");return;}
  setAiBusy(true);setMessage("");
  try{
   const token=await SecureStore.getItemAsync("nexora_session");
   if(!token)throw new Error("Your session has expired. Sign in again.");
   const {ok,data:d}=await apiRequest("/v1/business/ai-plan",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({business_name:name,industry,customer,problem,offer,budget,duration_days:days})});
   if(!ok)throw new Error(d.error||"AI planning failed");
   setAiPlan(d.plan);setPlan(d.plan);setNotes(d.plan);setMessage("AI business plan generated. Review it and save it to your workspace.");
  }catch(e){setMessage(e instanceof Error?e.message:"AI planning is temporarily unavailable.");}
  finally{setAiBusy(false);}
 };
 const save=async()=>{
  if(!signedIn){setMessage("Sign in in Profile before saving.");return;}
  setBusy(true);
  try{const token=await SecureStore.getItemAsync("nexora_session");if(!token)throw new Error("Your session has expired. Sign in again.");const {ok,data:d}=await apiRequest("/v1/business/workspace",{method:"PUT",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({business_name:name,tagline,goals:notes||plan})});if(!ok)throw new Error(d.error||"Save failed");setMessage("Workspace saved to your ALPINOSS account.");}
  catch(e){setMessage(e instanceof Error?e.message:"Could not save workspace.");}
  finally{setBusy(false);}
 };
 const tabs=[["planner","Make a plan"],["swot","Check the idea"],["tasks","Next steps"]] as const;
 return <View>
  <View style={s.card}><Text style={s.note}>ALPINOSS BUSINESS STUDIO</Text><Text style={s.title}>Make your next idea happen.</Text><Text style={s.text}>Start with a simple plan, check whether the idea makes sense, then follow a short list of practical steps. You can begin with only a few details.</Text><View style={{flexDirection:"row",flexWrap:"wrap",gap:7,marginTop:14}}>{tabs.map(([id,label])=><TouchableOpacity key={id} onPress={()=>setTool(id)} style={{padding:9,borderRadius:8,borderWidth:1,borderColor:tool===id?C.cyan:C.line,backgroundColor:tool===id?"#18384A":"transparent"}}><Text style={{color:tool===id?C.cyan:C.text,fontWeight:"700"}}>{label}</Text></TouchableOpacity>)}</View></View>
  {tool==="planner"&&<View style={s.card}><Text style={s.title}>Business plan builder</Text><Text style={s.text}>Fill in what you know. Blank fields are allowed.</Text>{field("PROJECT NAME",name,setName,"Business name")}{field("SHORT POSITIONING",tagline,setTagline,"What do you offer?")}{field("MARKET / INDUSTRY",industry,setIndustry,"e.g. digital services, retail, software")}{field("TARGET CUSTOMER",customer,setCustomer,"Who is most likely to buy?")}{field("CUSTOMER PROBLEM",problem,setProblem,"What problem are you solving?",true)}{field("YOUR OFFER / SOLUTION",offer,setOffer,"What will the customer receive?",true)}{field("STARTING BUDGET (EUR)",budget,setBudget,"0")}{field("PLAN DURATION (DAYS)",days,setDays,"30")}<TouchableOpacity style={s.button} onPress={makePlan}><Text style={s.buttonText}>GENERATE ACTION PLAN</Text></TouchableOpacity>
  <TouchableOpacity disabled={aiBusy||!aiAvailable||!signedIn} style={[s.button,{backgroundColor:aiAvailable?"#6EA8FF":C.line,opacity:aiBusy||!aiAvailable||!signedIn?0.7:1}]} onPress={generateWithAI}><Text style={s.buttonText}>{aiBusy?"AI IS PREPARING YOUR PLAN...":!signedIn?"SIGN IN TO USE ALPINOSS AI":!aiStatusChecked?"CHECKING AI AVAILABILITY...":aiAvailable?"GENERATE WITH ALPINOSS AI":"AI PLANNING NOT ENABLED YET"}</Text></TouchableOpacity>{signedIn&&aiStatusChecked&&!aiAvailable&&<Text style={s.note}>Server AI is not enabled yet. Manual planning and saving are available.</Text>}{!!(aiPlan||plan)&&<View style={{marginTop:16,padding:12,borderWidth:1,borderColor:C.line,borderRadius:10}}><Text style={s.note}>YOUR ACTION PLAN</Text><Text selectable style={[s.text,{color:C.text,lineHeight:22,marginTop:8}]}>{aiPlan||plan}</Text></View>}</View>}
  {tool==="swot"&&<View style={s.card}><Text style={s.title}>SWOT analysis</Text><Text style={s.text}>Identify internal strengths and weaknesses, then external opportunities and threats.</Text>{field("STRENGTHS",strengths,setStrengths,"What advantages do you have?",true)}{field("WEAKNESSES",weaknesses,setWeaknesses,"What is missing or difficult?",true)}{field("OPPORTUNITIES",opportunities,setOpportunities,"What customer or market gap exists?",true)}{field("THREATS",threats,setThreats,"What could block success?",true)}<TouchableOpacity style={s.button} onPress={()=>{const report=["SWOT ANALYSIS — "+name,"STRENGTHS\n"+(strengths||"Not entered"),"WEAKNESSES\n"+(weaknesses||"Not entered"),"OPPORTUNITIES\n"+(opportunities||"Not entered"),"THREATS\n"+(threats||"Not entered"),"NEXT STEP\nTurn the strongest opportunity into a small customer test."].join("\n\n");setPlan(report);setNotes(report);setTool("planner");setMessage("SWOT report prepared. Save it from your workspace.");}}><Text style={s.buttonText}>PREPARE SWOT REPORT</Text></TouchableOpacity></View>}
  {tool==="tasks"&&<View style={s.card}><Text style={s.title}>First execution checklist</Text><Text style={s.text}>A repeatable sequence to move from idea to a first validated offer.</Text>{["Define one target customer and one urgent problem","Write a one-sentence offer and customer outcome","Review five competitors and their prices","Interview five potential customers online","Create a simple offer page and contact method","Run one small pilot and collect feedback","Review leads, conversion, costs and satisfaction"].map((t,i)=><TouchableOpacity key={i} onPress={()=>setDoneTasks(current=>current.includes(i)?current.filter(x=>x!==i):[...current,i])} style={{paddingVertical:12,borderBottomWidth:1,borderColor:C.line,flexDirection:"row",gap:10,alignItems:"center"}}><View style={{width:22,height:22,borderRadius:6,borderWidth:1,borderColor:doneTasks.includes(i)?C.cyan:C.line,backgroundColor:doneTasks.includes(i)?C.cyan:"transparent",alignItems:"center",justifyContent:"center"}}><Text style={{color:C.bg,fontWeight:"900"}}>{doneTasks.includes(i)?"✓":""}</Text></View><Text style={[s.text,{flex:1,color:doneTasks.includes(i)?C.muted:C.text,textDecorationLine:doneTasks.includes(i)?"line-through":"none"}]}>{t}</Text></TouchableOpacity>)}<Text style={s.note}>{doneTasks.length} of 7 steps completed</Text></View>}
  <View style={s.card}><Text style={s.note}>MULTI-PROJECT WORKSPACE</Text><Text style={s.title}>Your projects</Text><Text style={s.text}>Create separate projects, keep their stage and save practical next steps.</Text>
  <Text style={s.label}>SELECT PROJECT</Text><View style={{flexDirection:"row",flexWrap:"wrap",gap:7,marginTop:4,marginBottom:8}}>{projects.map(p=><TouchableOpacity key={p.id} onPress={()=>setSelectedProjectId(p.id)} style={{padding:9,borderRadius:8,borderWidth:1,borderColor:selectedProjectId===p.id?C.cyan:C.line,backgroundColor:selectedProjectId===p.id?"#18384A":"transparent"}}><Text style={{color:selectedProjectId===p.id?C.cyan:C.text,fontWeight:"700"}}>{p.name}</Text></TouchableOpacity>)}</View>
  {field("PROJECT NAME",projectName,setProjectName,"Name this project")}
  {field("PROJECT BRIEF",projectDescription,setProjectDescription,"Describe the idea and intended result...",true)}
  <Text style={s.label}>PROJECT STAGE</Text><View style={{flexDirection:"row",flexWrap:"wrap",gap:7}}>{[["idea","Idea"],["understanding","Understand"],["validation","Validate"],["planning","Plan"],["creation","Create"],["action","Act"],["learning","Learn"],["completed","Completed"]].map(([value,label])=><TouchableOpacity key={value} onPress={()=>setProjectStage(value)} style={{padding:8,borderRadius:8,borderWidth:1,borderColor:projectStage===value?C.cyan:C.line}}><Text style={{color:projectStage===value?C.cyan:C.text,fontSize:12}}>{label}</Text></TouchableOpacity>)}</View>
  <View style={{flexDirection:"row",gap:8}}><TouchableOpacity disabled={projectBusy} style={[s.button,{flex:1}]} onPress={selectedProjectId?saveProject:createProject}><Text style={s.buttonText}>{projectBusy?"SAVING...":selectedProjectId?"SAVE PROJECT":"CREATE PROJECT"}</Text></TouchableOpacity><TouchableOpacity style={[s.button,{flex:1,backgroundColor:C.line}]} onPress={()=>{setSelectedProjectId("");setProjectName("");setProjectDescription("");setProjectStage("idea");setProjectTasks([]);}}><Text style={[s.buttonText,{color:C.text}]}>NEW PROJECT</Text></TouchableOpacity></View>
  {!!selectedProjectId&&<View style={[s.card,{borderColor:C.cyan,backgroundColor:"#0A2032"}]}><Text style={s.note}>ALPINOSS SMART CONVERSION ENGINE</Text><Text style={[s.title,{fontSize:17,marginTop:6}]}>Recommended next step</Text><Text style={[s.text,{marginBottom:8}]}>The engine evaluates the project stage, unfinished tasks, assumptions and saved evidence. It recommends one practical next action; it does not automatically purchase services or change account access.</Text>{nextAction?.action?<><Text style={[s.text,{color:C.text,fontWeight:"800",marginBottom:6}]}>{nextAction.action.title}</Text><Text style={s.text}>{nextAction.action.reason}</Text>{!!nextAction.action.suggested_task&&<Text style={[s.text,{marginTop:8}]}>Suggested activity: {nextAction.action.suggested_task}</Text>}{!!nextAction.action.expected_outcome&&<Text style={[s.text,{marginTop:8}]}>Expected result: {nextAction.action.expected_outcome}</Text>}<Text style={s.note}>Estimated effort: {nextAction.action.estimated_effort||"Not estimated"}</Text>{!["complete_existing_task","resolve_blocked_task"].includes(nextAction.action.code)&&<TouchableOpacity disabled={projectBusy} style={s.button} onPress={addRecommendedTask}><Text style={s.buttonText}>ADD RECOMMENDED STEP TO TASKS</Text></TouchableOpacity>}</>:<Text style={s.text}>{nextAction?.status==="complete"?"This project is marked as completed.":"Loading project guidance or guidance is unavailable."}</Text>}</View>}
  {!!selectedProjectId&&<><Text style={[s.title,{fontSize:16,marginTop:18}]}>Project tasks</Text>{field("NEXT ACTION",newTaskTitle,setNewTaskTitle,"e.g. Speak to five potential customers")}<TouchableOpacity disabled={projectBusy} style={s.button} onPress={addProjectTask}><Text style={s.buttonText}>ADD TASK</Text></TouchableOpacity>{projectTasks.map(task=><TouchableOpacity key={task.id} onPress={()=>toggleProjectTask(task)} style={{paddingVertical:11,borderBottomWidth:1,borderColor:C.line,flexDirection:"row",justifyContent:"space-between",gap:10}}><Text style={[s.text,{flex:1,color:task.status==="done"?C.muted:C.text,textDecorationLine:task.status==="done"?"line-through":"none"}]}>{task.title}</Text><Text style={s.note}>{task.status==="done"?"DONE":"MARK DONE"}</Text></TouchableOpacity>)}{!projectTasks.length&&<Text style={s.note}>No saved tasks yet.</Text>}</>}
  {!projects.length&&<Text style={s.note}>No projects yet. Create your first project above.</Text>}
  {!!message&&<Text style={s.note}>{message}</Text>}
  </View>
  <View style={s.card}><Text style={s.title}>My saved workspace</Text><Text style={s.text}>Your project profile and notes are saved to your ALPINOSS account.</Text>{field("PROJECT NOTES / PLAN",notes,setNotes,"Generate a plan or write your own notes...",true)}<TouchableOpacity disabled={busy} style={s.button} onPress={save}><Text style={s.buttonText}>{busy?"SAVING...":"SAVE WORKSPACE"}</Text></TouchableOpacity>{!!message&&<Text style={s.note}>{message}</Text>}{!signedIn&&<Text style={s.note}>Sign in in Profile to save your work privately.</Text>}</View>
 </View>;
}
