(function () {
  "use strict";
  var dialog=document.querySelector("[data-page-status-dialog]");
  if(!dialog)return;
  var acknowledgement=dialog.querySelector("[data-page-status-ack]");
  var continueButton=dialog.querySelector("[data-page-status-continue]");
  var feedback=dialog.querySelector("[data-page-status-feedback]");
  if(!acknowledgement||!continueButton)return;

  var pageIdMeta=document.querySelector('meta[name="astro-page-id"]');
  var pageVersionMeta=document.querySelector('meta[name="astro-page-notice-version"]');
  var stagingVersionMeta=document.querySelector('meta[name="astro-staging-ack-version"]');
  var accountRuntimeMeta=document.querySelector('meta[name="astro-account-runtime"]');
  var genesisRuntimeMeta=document.querySelector('meta[name="astro-supporter-runtime"]');
  var isWorkerStaging=Boolean(window.location.protocol==="https:"&&
    ((accountRuntimeMeta&&accountRuntimeMeta.content==="worker-staging")||
     (genesisRuntimeMeta&&genesisRuntimeMeta.content==="worker-staging")));
  var stagingAckVersion=stagingVersionMeta?stagingVersionMeta.content:"";
  var noticeVersion=pageVersionMeta?pageVersionMeta.content:"page-status-v1";
  var query=new URLSearchParams(window.location.search);
  var requestedRoute=query.get("route")||window.location.pathname;
  var destination=query.get("destination")||"";

  function readSession(key){try{return window.sessionStorage.getItem(key)}catch(_error){return null}}
  function writeSession(key,value){try{window.sessionStorage.setItem(key,value);return true}catch(_error){return false}}
  function normalizeRoute(value){
    var route=String(value||"/").split("?")[0].split("#")[0];
    if(!route.startsWith("/"))route="/"+route;
    route=route.replace(/\\/g,"/").replace(/\/{2,}/g,"/");
    return route.slice(0,180);
  }
  function routeLabel(route){
    var last=normalizeRoute(route).split("/").filter(Boolean).pop()||"AstroCrown";
    return last.replace(/[-_]+/g," ").replace(/\b\w/g,function(letter){return letter.toUpperCase()});
  }

  var normalizedRoute=normalizeRoute(requestedRoute);
  var effectiveDestination=destination||routeLabel(normalizedRoute);
  var rawPageId=pageIdMeta?pageIdMeta.content:"page";
  var pageId=rawPageId==="future-destination"?"future-destination:"+normalizedRoute.toLowerCase():rawPageId;
  var pageAckKey="astrocrown:page-status:"+pageId+":"+noticeVersion;
  var stagingAckKey="astrocrown:staging-status:"+stagingAckVersion;

  function cachedStagingAckValid(){
    if(!isWorkerStaging||!stagingAckVersion)return !isWorkerStaging;
    var cached=null;
    try{cached=JSON.parse(readSession(stagingAckKey)||"null")}catch(_error){cached=null}
    return Boolean(cached&&cached.version===stagingAckVersion&&
      Number.isFinite(Date.parse(cached.expiresAt))&&Date.parse(cached.expiresAt)>Date.now()+30000);
  }
  var envValue=dialog.querySelector("[data-page-status-environment]");
  if(envValue)envValue.textContent=isWorkerStaging?"STAGING · public test environment":"DEVELOPMENT · preview environment";
  var ribbon=document.querySelector("[data-page-environment]");
  if(ribbon){
    var requestedRibbon=isWorkerStaging?ribbon.getAttribute("data-staging-label"):ribbon.getAttribute("data-development-label");
    ribbon.textContent=requestedRibbon||(isWorkerStaging
      ?"STAGING · PRE-LAUNCH · ILLUSTRATIVE MARKET DATA"
      :"DEVELOPMENT PREVIEW · PRE-LAUNCH · ILLUSTRATIVE MARKET DATA");
  }
  var destinationTitle=document.querySelector("[data-requested-destination]");
  if(destinationTitle){destinationTitle.textContent=effectiveDestination+" is not yet available";document.title="AstroCrown · "+effectiveDestination+" — Not Yet Available"}
  var destinationRoute=document.querySelector("[data-requested-route]");
  if(destinationRoute)destinationRoute.textContent=normalizedRoute;

  function setFeedback(message){if(!feedback)return;feedback.textContent=message;feedback.hidden=!message}
  function closeDialog(){if(typeof dialog.close==="function"&&dialog.open)dialog.close();else dialog.removeAttribute("open")}
  function openDialog(force){
    if(!force&&readSession(pageAckKey)==="acknowledged"&&cachedStagingAckValid()){
      document.documentElement.classList.add("page-status-acknowledged");return;
    }
    acknowledgement.checked=false;continueButton.disabled=true;
    continueButton.textContent="I understand. Continue";setFeedback("");
    if(typeof dialog.showModal==="function"){if(!dialog.open)dialog.showModal()}
    else{dialog.setAttribute("open","");dialog.setAttribute("aria-modal","true")}
    acknowledgement.focus();
  }
  acknowledgement.addEventListener("change",function(){continueButton.disabled=!acknowledgement.checked});
  continueButton.addEventListener("click",async function(){
    if(!acknowledgement.checked||continueButton.disabled)return;
    continueButton.disabled=true;continueButton.textContent="Confirming…";setFeedback("");
    try{
      if(isWorkerStaging&&!stagingAckVersion){
        throw new Error("This staging page is missing its current status acknowledgement version. Access is blocked until the page configuration is corrected.");
      }
      if(isWorkerStaging&&stagingAckVersion&&!cachedStagingAckValid()){
        var response=await fetch("/api/staging/acknowledge",{
          method:"POST",credentials:"same-origin",cache:"no-store",
          headers:{"Accept":"application/json","Content-Type":"application/json"},
          body:JSON.stringify({noticeVersion:stagingAckVersion})
        });
        var result=await response.json();
        if(!response.ok||result.acknowledged!==true||result.noticeVersion!==stagingAckVersion||typeof result.expiresAt!=="string")
          throw new Error(result.error||"The staging acknowledgement could not be verified.");
        writeSession(stagingAckKey,JSON.stringify({version:stagingAckVersion,expiresAt:result.expiresAt}));
      }
      writeSession(pageAckKey,"acknowledged");
      document.documentElement.classList.add("page-status-acknowledged");closeDialog();
    }catch(error){
      setFeedback(error&&error.message?error.message:"The acknowledgement could not be confirmed. Please retry; restricted services remain unavailable.");
      continueButton.textContent="Retry acknowledgement";continueButton.disabled=!acknowledgement.checked;
    }
  });
  dialog.addEventListener("cancel",function(event){
    event.preventDefault();setFeedback("Please acknowledge this page notice or use “Leave this page” to exit without continuing.");
  });
  dialog.addEventListener("click",function(event){
    if(event.target===dialog){event.preventDefault();setFeedback("Please acknowledge this page notice or use “Leave this page” to exit without continuing.")}
  });
  document.addEventListener("click",function(event){
    var link=event.target&&event.target.closest?event.target.closest('a[href="#page-status-notice"]'):null;
    if(!link)return;event.preventDefault();openDialog(true);
  });
  openDialog(false);
}());