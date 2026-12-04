(* Uso: wolframscript -file publicar-api-v2.wls <nome-do-objeto> [recriar]
   "recriar" apaga o objeto antes de publicar (novo UUID, nova data de arquivamento de 60 dias; mesma URL por nome).
   Le simulador-circuitos-api-v2.wl desta pasta, monta o APIFunction e publica com Permissions -> "Public".
   Exige sessao de nuvem ja conectada ($CloudConnected). Nao contem senha. *)
nome = $ScriptCommandLine[[2]];
dir = DirectoryName[$InputFileName];
If[!TrueQ[$CloudConnected], Print["ERRO: sem sessao de nuvem."]; Exit[1]];
Block[{$CharacterEncoding = "UTF-8"}, Get[FileNameJoin[{dir, "simulador-circuitos-api-v2.wl"}]]];
If[DownValues[processCircuitSeguro] === {}, Print["ERRO: processCircuitSeguro nao definido."]; Exit[1]];
Scan[If[!MemberQ[Attributes[#], Locked], Quiet[ClearAttributes[#, ReadProtected]]] &, Join[Names["Global`*"], Names["SimbCircuitoPriv`*"]]];
definicoesAPI = Language`ExtendedFullDefinition[processCircuitSeguro];
apiEndpoint = With[{defs = definicoesAPI},
  APIFunction[{"netlist" -> "String"}, (Language`ExtendedFullDefinition[] = defs; processCircuitSeguro[#netlist]) &, "String"]];
obj = CloudObject[nome];
info = Quiet[CloudObjectInformation[obj]];
If[Head[info] === CloudObjectInformationData && (TrueQ[First[info]["IsArchived"]] || MemberQ[$ScriptCommandLine, "recriar"]),
  Print["apagando o objeto antes de publicar"]; DeleteObject[obj]];
res = CloudDeploy[apiEndpoint, obj, Permissions -> "Public", IncludeDefinitions -> True];
Print["deploy: ", res];
If[Head[res] =!= CloudObject, Exit[1]];
teste = "{\"Config\":{\"Modo\":\"DC\"},\"Netlist\":[{\"Componente\":\"V1\",\"Tipo\":\"VoltageSource\",\"Valor\":\"10\",\"Nos\":[1,0]},{\"Componente\":\"R1\",\"Tipo\":\"Resistor\",\"Valor\":\"100\",\"Nos\":[1,0]}]}";
r = Quiet[URLExecute[res, {"netlist" -> teste}, "RawJSON"]];
l = ImportString[processCircuitSeguro[teste], "RawJSON"];
Print["confere: ", AssociationQ[r] && r === l];
i = First[CloudObjectInformation[res]];
Print["UUID: ", i["UUID"], " | Permissions: ", i["Permissions"], " | Created: ", DateString[i["Created"], {"Day", "/", "Month", "/", "Year", " ", "Hour", ":", "Minute"}], " | ArchivingDate: ", DateString[TimeZoneConvert[i["ArchivingDate"], -3], {"Day", "/", "Month", "/", "Year", " ", "Hour", ":", "Minute"}]];
