(* Avalie por último, depois dos testes.
   Publica processCircuitSeguro no mesmo objeto que o site já chama.
   processCircuit não leva os limites da v8. O script equivalente é publicar-api-v2.wls. *)

If[DownValues[processCircuitSeguro] === {},
  Print["ERRO: avalie antes a célula de definições. Esta célula não publica processCircuit."],
  Scan[
    If[!MemberQ[Attributes[#], Locked], Quiet[ClearAttributes[#, ReadProtected]]] &,
    Join[Names["Global`*"], Names["SimbCircuitoPriv`*"]]
  ];
  definicoesAPI = Language`ExtendedFullDefinition[processCircuitSeguro];
  apiEndpoint = With[{defs = definicoesAPI},
    APIFunction[
      {"netlist" -> "String"},
      (Language`ExtendedFullDefinition[] = defs; processCircuitSeguro[#netlist]) &,
      "String"
    ]
  ];
  CloudDeploy[apiEndpoint, "simulador-circuitos-api-v2", Permissions -> "Public", IncludeDefinitions -> True]
]
