(* Runner local para testes de regressão da API (processCircuitSeguro). *)
(* Uso: wolfram -script tests/api/run-wl.wls <wlPath> <inJson> <outJson> *)
args = Rest[$CommandLine];
idx = FirstPosition[args, _String?(StringEndsQ[#, ".wls"] &), {0}][[1]];
params = If[idx > 0, Drop[args, idx], $ScriptCommandLine[[2 ;;]]];
wlPath = params[[1]];
inPath = params[[2]];
outPath = params[[3]];

Block[{$CharacterEncoding = "UTF-8"}, Get[wlPath]];
casos = Import[inPath, "RawJSON"];
saida = Association[];
Do[
  id = c["id"];
  pStr = ExportString[c["payload"], "RawJSON", "Compact" -> True];
  res = TimeConstrained[processCircuitSeguro[pStr], 30, "{\"Erro\":\"Timeout >30s\"}"];
  saida[id] = ImportString[res, "RawJSON"],
  {c, casos}
];
Export[outPath, saida, "RawJSON"];
Print["OK ", Length[casos], " casos executados."];
