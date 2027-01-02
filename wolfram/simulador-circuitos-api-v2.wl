(* Simulador de Circuitos PUB - API Wolfram Cloud (simulador-circuitos-api-v2), versao v8 (seguranca), 04/12/2026.
   Este arquivo e o fonte exato publicado. Publicar com publicar-api-v2.wls (mesma pasta). *)

(* ===== v8: leitura segura de valores (sem ToExpression em texto do usuario) ===== *)

$segMaxTexto = 200;
$segMaxTokens = 120;
$segMaxExpoenteCientifico = 30;
$segMaxExpoenteNumerico = 30;
$segMaxExpoenteSimbolo = 8;
$segMaxGrauSimbolo = 16;
$segMaxDigitos = 40;
$segMaxModulo = 10^60;
$segMaxFolhas = 400;
$segMaxNome = 40;
$segMaxSimbolos = 20;

$regexTokenSeguro = "(\\d+\\.?\\d*(?:[eE][+-]?\\d+|\\*\\^[+-]?\\d+)?|\\.\\d+(?:[eE][+-]?\\d+|\\*\\^[+-]?\\d+)?)|([A-Za-z][A-Za-z0-9_]*)|([-+*/()^])|(\\s+)|(.)";

segFalha[] := Throw[$Failed, "segFalha"];

segTokens[str_String] := Module[{t},
  If[StringLength[str] == 0 || StringLength[str] > $segMaxTexto, Return[$Failed]];
  t = StringCases[str, RegularExpression[$regexTokenSeguro] :> {"$1", "$2", "$3", "$4", "$5"}];
  If[t === {} || StringJoin[Flatten[t]] =!= str || AnyTrue[t, #[[5]] =!= "" &], Return[$Failed]];
  t = Map[Which[#[[1]] =!= "", {"n", #[[1]]}, #[[2]] =!= "", {"id", #[[2]]}, #[[3]] =!= "", {"op", #[[3]]}, True, Nothing] &, t];
  If[t === {} || Length[t] > $segMaxTokens, $Failed, t]
];

(* Analisador descendente: + - * / ^, parenteses, sinal unario e multiplicacao por justaposicao (2a, 2(3)).
   Devolve uma arvore inerte (segNum, segNome, segNeg, segBin, segPot); nada e avaliado aqui. *)
segArvore[tk_List] := Catch[Module[{p = 1, n = Length[tk], prof = 0, olha, soma, termo, unario, potencia, potUnario, primario, inicioPrimarioQ, r},
  olha[] := If[p <= n, tk[[p]], {"fim", ""}];
  inicioPrimarioQ[] := MatchQ[olha[], {"n" | "id", _} | {"op", "("}];
  soma[] := Module[{a = termo[], o},
    While[MatchQ[olha[], {"op", "+" | "-"}], o = olha[][[2]]; p++; a = segBin[o, a, termo[]]];
    a];
  termo[] := Module[{a = unario[], o},
    While[True,
      Which[
        MatchQ[olha[], {"op", "*" | "/"}], o = olha[][[2]]; p++; a = segBin[o, a, unario[]],
        inicioPrimarioQ[], a = segBin["*", a, potencia[]],
        True, Break[]]];
    a];
  unario[] := Which[
    MatchQ[olha[], {"op", "-"}], p++; segNeg[unario[]],
    MatchQ[olha[], {"op", "+"}], p++; unario[],
    True, potencia[]];
  potencia[] := Module[{b = primario[]},
    If[MatchQ[olha[], {"op", "^"}], p++; segPot[b, potUnario[]], b]];
  potUnario[] := Which[
    MatchQ[olha[], {"op", "-"}], p++; segNeg[potUnario[]],
    MatchQ[olha[], {"op", "+"}], p++; potUnario[],
    True, potencia[]];
  primario[] := Module[{tok = olha[], v},
    Which[
      tok[[1]] === "n", p++; segNum[tok[[2]]],
      tok[[1]] === "id", p++; segNome[tok[[2]]],
      tok === {"op", "("},
        p++; prof++; If[prof > 20, segFalha[]];
        v = soma[];
        If[olha[] =!= {"op", ")"}, segFalha[]];
        p++; prof--; v,
      True, segFalha[]]];
  r = soma[];
  If[p =!= n + 1, segFalha[]];
  r], "segFalha"];

(* Numero literal ja validado pela regex. exato -> racional exato; senao, com ponto decimal vira real de maquina. *)
segNumero[txt_String, exato_] := Module[{partes, mant, expo, ip, fp, val},
  partes = StringSplit[txt, RegularExpression["[eE]|\\*\\^"]];
  If[Length[partes] > 2, segFalha[]];
  mant = partes[[1]];
  expo = If[Length[partes] == 2, If[StringStartsQ[partes[[2]], "-"], -1, 1]*FromDigits[StringDelete[partes[[2]], "+" | "-"]], 0];
  If[StringLength[mant] > $segMaxDigitos || Abs[expo] > $segMaxExpoenteCientifico, segFalha[]];
  {ip, fp} = If[StringContainsQ[mant, "."], StringSplit[mant, ".", All][[{1, 2}]], {mant, ""}];
  val = If[ip <> fp === "", 0, FromDigits[ip <> fp]]/10^StringLength[fp]*10^expo;
  If[exato || !StringContainsQ[mant, "."], val, N[val]]
];

segNumerosEm[x_] := Flatten[Cases[x, _Integer | _Rational | _Real | _Complex, {0, Infinity}] /. Complex[a_, b_] :> {a, b}];

segChecar[x_] := Module[{pots},
  If[!FreeQ[x, DirectedInfinity | Indeterminate | ComplexInfinity | Overflow[] | Underflow[]], segFalha[]];
  If[LeafCount[x] > $segMaxFolhas, segFalha[]];
  If[!AllTrue[segNumerosEm[x], Abs[N[#]] <= $segMaxModulo && (Head[#] =!= Rational || Denominator[#] <= $segMaxModulo) &], segFalha[]];
  pots = Cases[x, Power[b_, e_] :> {b, e}, {0, Infinity}];
  If[!AllTrue[pots, NumericQ[#[[2]]] && (NumericQ[#[[1]]] || (IntegerQ[#[[2]]] && Abs[#[[2]]] <= $segMaxGrauSimbolo)) &], segFalha[]];
  x
];

segAvaliar[arv_, exato_] := Module[{ev},
  ev[segNum[t_]] := segChecar[segNumero[t, exato]];
  ev[segNome[nm_]] := If[exato, simbolo[nm], segFalha[]];
  ev[segNeg[a_]] := segChecar[-ev[a]];
  ev[segBin["+", a_, b_]] := segChecar[ev[a] + ev[b]];
  ev[segBin["-", a_, b_]] := segChecar[ev[a] - ev[b]];
  ev[segBin["*", a_, b_]] := segChecar[ev[a]*ev[b]];
  ev[segBin["/", a_, b_]] := Module[{x = ev[a], y = ev[b]},
    If[y === 0 || (NumericQ[y] && TrueQ[y == 0]) || TrueQ[Together[y] === 0], segFalha[]];
    segChecar[x/y]];
  ev[segPot[a_, b_]] := Module[{x = ev[a], y = ev[b]},
    Which[
      !NumericQ[y], segFalha[],
      NumericQ[x], If[Abs[N[y]] > $segMaxExpoenteNumerico, segFalha[]],
      True, If[!IntegerQ[y] || Abs[y] > $segMaxExpoenteSimbolo, segFalha[]]];
    segChecar[x^y]];
  ev[_] := segFalha[];
  Quiet[ev[arv]]
];

(* Le um valor numerico (DC/AC). Sem nomes. *)
numeroSeguro[str_String] := Catch[Module[{tk, arv, x},
  tk = segTokens[str];
  If[tk === $Failed || NoneTrue[tk, #[[1]] === "n" &], segFalha[]];
  arv = segArvore[tk];
  If[arv === $Failed, segFalha[]];
  x = segAvaliar[arv, False];
  If[NumericQ[x] && FreeQ[x, DirectedInfinity | Indeterminate | ComplexInfinity], x, $Failed]
], "segFalha"];

valorSeguro[v_] := Which[
  IntegerQ[v], If[Abs[v] <= $segMaxModulo, v, $Failed],
  Head[v] === Real, Which[
    v == 0, 0.,
    10^-5 <= Abs[v] < 10^6, numeroSeguro[StringTrim[ToString[v]]],
    Abs[v] <= $segMaxModulo, v,
    True, $Failed],
  StringQ[v], numeroSeguro[v],
  True, $Failed
];

parseValue[val_String] := numeroSeguro[val];
parseValue[val_] := val;


cleanTeX[expr_]:=StringReplace[ToString[expr,TeXForm],{"$\\_$"->"_","\\text{i}"->"i","\\text{v}"->"v","\\text{"->"","}"->""}];

fmtNum[x_]:=Module[{v=N[x],e,m,s},If[Abs[v]<10^-12,"0",e=Floor[Log10[Abs[v]]];
m=Round[Abs[v]*10^(5-e)];
If[m>=10^6,m=Round[m/10];e=e+1];
s=IntegerString[m];
If[v<0,"-",""]<>StringTake[s,1]<>"."<>StringDrop[s,1]<>"e"<>ToString[e]]];

formatResult[val_,modo_]:=Module[{num=N[val],mag,ang},If[modo=="AC",If[Abs[num]<10^-12,"0",mag=fmtNum[Abs[num]];
ang=Round[Arg[num]/Degree,0.01];
mag<>" ∠ "<>ToString[ang]<>"°"],fmtNum[Re[Chop[num]]]]];


 
modoDominioSQ[m_] := Module[{u = ToUpperCase[StringTrim[ToString[m]]]},
  MemberQ[{"S", "LAPLACE", "S-DOMINIO", "SDOMINIO"}, u]
];

normalizarLaplace[tipo_] := Module[{u = ToLowerCase[StringTrim[ToString[tipo]]]},
  Switch[u,
    "step" | "u" | "degrau", "step",
    "impulse" | "delta" | "impulso", "impulse",
    "exp" | "exponential" | "exponencial", "exponential",
    _, "step"
  ]
];


decimalExato[str_String] := Module[{partes, mant, expo, sinal, ip, fp},
  partes = StringSplit[ToLowerCase[str], "e"];
  mant = partes[[1]];
  expo = If[Length[partes] > 1, If[StringStartsQ[partes[[2]], "-"], -1, 1]*FromDigits[StringDelete[partes[[2]], "+" | "-"]], 0];
  sinal = If[StringStartsQ[mant, "-"], -1, 1];
  mant = StringDelete[mant, "+" | "-"];
  If[StringLength[mant] > $segMaxDigitos || Abs[expo] > $segMaxExpoenteCientifico, Return[$Failed]];
  {ip, fp} = If[StringContainsQ[mant, "."], StringSplit[mant, ".", All][[{1, 2}]], {mant, ""}];
  sinal*If[ip <> fp === "", 0, FromDigits[ip <> fp]]/10^StringLength[fp]*10^expo
];

valorExato[v_] := Module[{str, x},
  Which[
    IntegerQ[v] || Head[v] === Rational, v,
    Head[v] === Real, Rationalize[v, 0],
    Head[v] === Complex, Rationalize[v, 0],
    StringQ[v],
      str = StringDelete[StringTrim[v], " "];
      If[StringMatchQ[str, RegularExpression["[+-]?(\\d+\\.?\\d*|\\.\\d+)([eE][+-]?\\d+)?"]],
        decimalExato[str],
        x = expressaoSimbolica[str];
        If[NumericQ[x], x, $Failed]
      ],
    NumericQ[v] && !MatchQ[v, _Integer | _Rational | Complex[_Integer | _Rational, _Integer | _Rational]], Rationalize[N[v], 0],
    True, v
  ]
];

lerNumero[v_] := Which[
  NumericQ[v], valorExato[v],
  StringQ[v] && StringTrim[v] =!= "", Quiet[Check[valorExato[StringTrim[v]], $Failed]],
  True, $Failed
];

$simbS = <||>;

$regexToken = "(\\d+\\.?\\d*(?:[eE][+-]?\\d+)?|\\.\\d+(?:[eE][+-]?\\d+)?)|([A-Za-z][A-Za-z0-9_]*)|([-+*/()^])|(\\s+)|(.)";

simbolo[nome_String] := Module[{sym},
  If[KeyExistsQ[$simbS, nome], Return[$simbS[nome]]];
  sym = Symbol["SimbCircuitoPriv`p$" <> StringReplace[nome, "_" -> "$u"]];
  $simbS[nome] = sym;
  sym
];

tokensS[str_String] := StringCases[str, RegularExpression[$regexToken] :> {"$1", "$2", "$3", "$4", "$5"}];

expressaoSimbolica[str_String] := Catch[Module[{tk, arv, nomes, syms, expr, teste},
  tk = segTokens[str];
  If[tk === $Failed, segFalha[]];
  arv = segArvore[tk];
  If[arv === $Failed, segFalha[]];
  nomes = DeleteDuplicates[Cases[tk, {"id", nm_} :> nm]];
  If[AnyTrue[nomes, StringLength[#] > $segMaxNome &] || Length[Union[Keys[$simbS], nomes]] > $segMaxSimbolos, segFalha[]];
  syms = simbolo /@ nomes;
  expr = segAvaliar[arv, True];
  If[expr === $Failed || !FreeQ[expr, _DirectedInfinity | Indeterminate | ComplexInfinity], segFalha[]];
  teste = expr /. Thread[syms -> Table[1 + k/7, {k, Length[syms]}]];
  If[!NumericQ[teste], segFalha[]];
  Together[expr]
], "segFalha"];

lerValorS[v_] := Module[{str},
  Which[
    NumericQ[v], valorExato[v],
    StringQ[v] && StringTrim[v] =!= "",
      str = StringTrim[v];
      If[StringMatchQ[str, RegularExpression["[+-]?(\\d+\\.?\\d*|\\.\\d+)([eE][+-]?\\d+)?"]],
        decimalExato[str],
        expressaoSimbolica[str]
      ],
    True, $Failed
  ]
];

gregasS = {"alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta", "theta", "kappa", "lambda", "mu", "nu", "xi", "rho", "sigma", "tau", "phi", "chi", "psi", "omega", "Gamma", "Delta", "Theta", "Lambda", "Sigma", "Phi", "Psi", "Omega"};

texBaseS[b_String] := Which[
  MemberQ[gregasS, b], "\\" <> b,
  StringLength[b] == 1, b,
  True, "\\mathrm{" <> b <> "}"
];

texNomeS[nome_String] := Module[{p, m},
  Which[
    StringContainsQ[nome, "_"],
      p = StringSplit[nome, "_", 2];
      texBaseS[p[[1]]] <> "_{" <> StringReplace[p[[2]], "_" -> ","] <> "}",
    (m = StringCases[nome, RegularExpression["^(" <> StringRiffle[gregasS, "|"] <> ")(\\d+)$"] :> {"$1", "$2"}]) =!= {},
      "\\" <> m[[1, 1]] <> "_{" <> m[[1, 2]] <> "}",
    StringLength[nome] >= 2 && DigitQ[StringTake[nome, -1]],
      StringTake[nome, 1] <> "_{" <> StringDrop[nome, 1] <> "}",
    True, texBaseS[nome]
  ]
];

placeholdersS[] := Module[{nomes = Sort[Keys[$simbS]]},
  MapIndexed[{#1, $simbS[#1], "zzqq" <> IntegerString[#2[[1]], 26, 3]} &, nomes]
];

rInput[expr_] := Module[{ph = placeholdersS[]},
  If[ph === {} || FreeQ[expr, Alternatives @@ ph[[All, 2]]], ToString[expr, InputForm],
    StringReplace[ToString[expr /. Thread[ph[[All, 2]] -> (Symbol["Global`" <> #] & /@ ph[[All, 3]])], InputForm],
      Thread[ph[[All, 3]] -> ph[[All, 1]]]]
  ]
];

rTeX[expr_] := Module[{ph = placeholdersS[]},
  If[ph === {} || FreeQ[expr, Alternatives @@ ph[[All, 2]]], ToString[expr, TeXForm],
    StringReplace[ToString[expr /. Thread[ph[[All, 2]] -> (Symbol["Global`" <> #] & /@ ph[[All, 3]])], TeXForm],
      Join[Thread[("\\text{" <> # <> "}" &) /@ ph[[All, 3]] -> (texNomeS /@ ph[[All, 1]])], Thread[ph[[All, 3]] -> (texNomeS /@ ph[[All, 1]])]]]
  ]
];

textoS[x_] := rInput[x];

simbolosEm[expr_] := Select[Sort[Keys[$simbS]], !FreeQ[expr, $simbS[#]] &];

 
condicaoBruta[comp_Association, tipo_String] := Module[{chaves, ch},
  chaves = If[tipo == "Capacitor",
    {"v0", "V0", "CondicaoInicial"},
    {"i0", "I0", "CondicaoInicial"}
  ];
  ch = SelectFirst[chaves, KeyExistsQ[comp, #] &, None];
  If[ch === None, Missing["KeyAbsent"], comp[ch]]
];

numeroCondicao[comp_Association, tipo_String] := Module[{raw = condicaoBruta[comp, tipo], n},
  n = lerValorS[raw];
  If[n === $Failed, 0, n]
];

 
laplaceFonte[comp_Association] := Module[{lap, tipo, amp, alpha},
  lap = Lookup[comp, "Laplace", <||>];
  If[!AssociationQ[lap], lap = <||>];
  tipo = normalizarLaplace[Lookup[lap, "Tipo", "step"]];
  amp = lerValorS[Lookup[lap, "Amplitude", Lookup[comp, "Valor", 0]]];
  If[amp === $Failed, amp = 0];
  alpha = lerValorS[Lookup[lap, "Alpha", 0]];
  If[alpha === $Failed, alpha = 0];
  Switch[tipo,
    "impulse", amp,
    "exponential", amp/(s + alpha),
    _, amp/s
  ]
];

 
validarDominioS[components_List] := Module[
  {erros = {}, contagem = <||>, nome, tipo, nos, alvo, raw, pinos, faltando, n, k, sigla, campo},
  Do[
    nos = Lookup[comp, "Nos", {}];
    Do[
      If[NumericQ[n] && n >= 0 && Round[n] == n,
        k = Round[n];
        contagem[k] = Lookup[contagem, k, 0] + 1
      ],
      {n, nos}
    ],
    {comp, components}
  ];
  Do[
    nome = ToString[Lookup[comp, "Componente", "componente"]];
    tipo = ToString[Lookup[comp, "Tipo", ""]];
    nos = Lookup[comp, "Nos", {}];
    If[tipo == "Capacitor" || tipo == "Inductor",
      raw = condicaoBruta[comp, tipo];
      If[MissingQ[raw] || raw === Null || (StringQ[raw] && StringTrim[raw] === ""),
        If[tipo == "Capacitor",
          AppendTo[erros, "O capacitor " <> nome <> " está sem a condição inicial v(0). Informe a tensão inicial; use 0 se ele começa descarregado."],
          AppendTo[erros, "O indutor " <> nome <> " está sem a condição inicial i(0). Informe a corrente inicial; use 0 se ele começa sem corrente."]
        ],
        If[lerValorS[raw] === $Failed,
          If[tipo == "Capacitor",
            AppendTo[erros, "A condição inicial v(0) do capacitor " <> nome <> " não é um número nem um parâmetro simbólico válido. Use um número (ex.: 1.5), um nome que comece com letra (ex.: v10, vC1, V_0) ou uma expressão simples (ex.: 2*v10, -v20)."],
            AppendTo[erros, "A condição inicial i(0) do indutor " <> nome <> " não é um número nem um parâmetro simbólico válido. Use um número (ex.: 0.5), um nome que comece com letra (ex.: i0, iL1, I_0) ou uma expressão simples (ex.: 2*i0, -i0)."]
          ]
        ]
      ]
    ];
    If[(tipo == "VoltageSource" || tipo == "CurrentSource") && AssociationQ[Lookup[comp, "Laplace", None]],
      Do[
        raw = Lookup[comp["Laplace"], campo[[1]], Null];
        If[KeyExistsQ[comp["Laplace"], campo[[1]]] && lerValorS[raw] === $Failed,
          AppendTo[erros, campo[[2]] <> " da fonte " <> nome <> " não é um número nem um parâmetro simbólico válido. Use um número, um nome que comece com letra (ex.: A, V0, alpha) ou uma expressão simples (ex.: 2*A)."]
        ],
        {campo, {{"Amplitude", "A amplitude"}, {"Alpha", "O alpha"}}}
      ]
    ];
    If[tipo == "CCVS" || tipo == "CCCS",
      sigla = If[tipo == "CCVS", "H", "F"];
      alvo = StringTrim[ToString[Lookup[comp, "Alvo", ""]]];
      If[alvo == "" || alvo == "Null",
        AppendTo[erros, "A fonte " <> nome <> " (" <> sigla <> ") está sem referência de controle. Informe o Alvo: o nome do componente cuja corrente comanda essa fonte."],
        If[alvo == nome,
          AppendTo[erros, "A fonte " <> nome <> " (" <> sigla <> ") não pode usar a si mesma como referência de controle."],
          If[!MemberQ[components, c_ /; ToString[Lookup[c, "Componente", ""]] == alvo && c =!= comp],
            AppendTo[erros, "A fonte " <> nome <> " (" <> sigla <> ") aponta para \"" <> alvo <> "\", mas não há componente com esse nome. A referência de controle não foi resolvida."]
          ]
        ]
      ]
    ];
    If[tipo == "VCVS" || tipo == "VCCS",
      sigla = If[tipo == "VCVS", "E", "G"];
      pinos = {"Ctrl+", "Ctrl−"};
      faltando = {};
      Do[
        n = If[Length[nos] >= i, nos[[i]], Missing[]];
        If[!(NumericQ[n] && n >= 0 && Round[n] == n) || (Round[n] =!= 0 && Lookup[contagem, Round[n], 0] < 2),
          AppendTo[faltando, pinos[[i - 2]]]
        ],
        {i, 3, 4}
      ];
      If[faltando =!= {},
        AppendTo[erros,
          "A fonte " <> nome <> " (" <> sigla <>
          ") está sem a referência de controle resolvida (" <> StringRiffle[faltando, " e "] <>
          "). Conecte os dois pinos de controle a nós do circuito; o terra é o nó 0."
        ]
      ]
    ],
    {comp, components}
  ];
  erros
];

gaussRacionalQ[x_] := MatchQ[x, _Integer | _Rational | Complex[_Integer | _Rational, _Integer | _Rational]];

coefRacionaisQ[p_] := PolynomialQ[p, s] && AllTrue[CoefficientList[p, s], gaussRacionalQ];

sig4[x_] := Module[{v = Re[x], e, r},
  If[v == 0, 0,
    e = Floor[Log10[Abs[v]]];
    r = Round[v*10^(3 - e)]*10^(e - 3);
    If[IntegerQ[r], r, N[r]]
  ]
];

arred[x_] := If[gaussRacionalQ[x], x,
  If[Abs[Im[x]] > 0, Complex[sig4[Re[x]], sig4[Im[x]]] /. Complex[a_, 0 | 0.] :> a, sig4[Re[x]]]
];

raizesFator[f_] := Module[{d = Exponent[f, s], ex, nu},
  ex = If[d <= 2, Quiet[s /. Solve[f == 0, s]], {}];
  ex = Expand /@ ex;
  If[d >= 1 && Length[ex] == d && AllTrue[ex, gaussRacionalQ],
    ex,
    nu = s /. NSolve[f == 0, s, WorkingPrecision -> 40];
    Map[If[Abs[Im[#]] < 10^-25, Re[#], #] &, nu]
  ]
];

polosDe[den_] := Module[{lista = {}},
  Do[
    If[Exponent[par[[1]], s] >= 1,
      Do[AppendTo[lista, {r, par[[2]]}], {r, raizesFator[par[[1]]]}]
    ],
    {par, FactorList[den]}
  ];
  SortBy[lista, {-N[Re[#[[1]]]] &, -N[Im[#[[1]]]] &}]
];

formaS[expr_] := Module[{e = Together[expr]},
  TimeConstrained[Factor[e], 3, e]
];

simplesQ[x_] := Which[
  IntegerQ[x] || Head[x] === Rational, Denominator[x] <= 1000 && Abs[Numerator[x]] <= 10^6,
  Head[x] === Complex, simplesQ[Re[x]] && simplesQ[Im[x]],
  True, False
];

enxugar[x_] := If[simplesQ[x], x, Sow[True]; If[Im[x] == 0, sig4[x], Complex[sig4[Re[x]], sig4[Im[x]]]]];

termosTempo[polos_, num_, den_, modo_] := Module[
  {termos = {}, p, m, g, cs, ex, a, b, sig, om, k, pe},
  Do[
    {p, m} = pm;
    If[Im[p] < 0, Continue[]];
    g = num/PolynomialQuotient[den, (s - p)^m, s];
    cs = Table[(D[g, {s, m - k}] /. s -> p)/(m - k)!, {k, 1, m}];
    ex = gaussRacionalQ[p];
    If[Im[p] == 0,
      cs = Re[cs];
      cs = If[modo === "num", N[cs], If[ex, enxugar /@ cs, Sow[True]; sig4 /@ cs]];
      pe = If[modo === "num", N[p], If[ex, enxugar[p], sig4[p]]];
      AppendTo[termos, E^(pe t)*Sum[cs[[k]]*t^(k - 1)/(k - 1)!, {k, 1, m}]],
      sig = Re[p]; om = Im[p];
      a = 2*Re[cs]; b = -2*Im[cs];
      If[modo === "num",
        {a, b, sig, om} = N[{a, b, sig, om}],
        If[ex,
          {a, b} = Map[enxugar, {a, b}, {2}]; {sig, om} = enxugar /@ {sig, om},
          Sow[True]; {a, b} = Map[sig4, {a, b}, {2}]; {sig, om} = sig4 /@ {sig, om}
        ]
      ];
      AppendTo[termos, E^(sig t)*Sum[t^(k - 1)/(k - 1)!*(a[[k]]*Cos[om t] + b[[k]]*Sin[om t]), {k, 1, m}]]
    ],
    {pm, polos}
  ];
  Total[termos]
];

limparNumeros[expr_] := expr /. x_Real :> With[{r = Rationalize[x, 0]}, If[IntegerQ[r], r, x]];

rotuloTempo[tipo_String, id_String] := If[tipo == "v",
  <|"Rotulo" -> "v_" <> id <> "(t)", "RotuloTeX" -> "v_{" <> id <> "}(t)"|>,
  <|"Rotulo" -> "i_" <> id <> "(t)", "RotuloTeX" -> "i_{" <> StringReplace[id, "_" -> ","] <> "}(t)"|>
];

tempoDominio[expr_, rot_Association] := Module[
  {f, num, den, q, r, polos, exato, inv, invNum, delta, sigmas, freqs, tmax, nPts = 121, ts, ys, pares, fn, tt, val, saida},
  f = Together[expr];
  num = Numerator[f]; den = Denominator[f];
  If[!coefRacionaisQ[num] || !coefRacionaisQ[den], Return[Null]];
  {q, r} = PolynomialQuotientRemainder[num, den, s];
  polos = If[Exponent[den, s] >= 1, polosDe[den], {}];
  {inv, exato} = Reap[If[r === 0, 0, termosTempo[polos, r, den, "disp"]]];
  exato = (exato === {});
  inv = limparNumeros[inv];
  invNum = If[r === 0, 0, termosTempo[polos, r, den, "num"]];
  delta = Expand[Sum[Coefficient[q, s, j]*Derivative[j][DiracDelta][t], {j, 0, Exponent[q, s]}]];
  If[q === 0, delta = 0];
  sigmas = Cases[polos, {p_, _} /; N[Re[p]] < -10^-8 :> -N[Re[p]]];
  freqs = Cases[polos, {p_, _} /; Abs[N[Im[p]]] > 10^-8 :> Abs[N[Im[p]]]];
  tmax = Which[
    sigmas =!= {} && freqs =!= {}, Max[6/Min[sigmas], 3*2*Pi/Min[freqs]],
    sigmas =!= {}, 6/Min[sigmas],
    freqs =!= {}, 4*2*Pi/Min[freqs],
    True, 1.
  ];
  tmax = N[Clip[tmax, {10^-6, 10^4}]];
  ts = Range[0, nPts - 1]*tmax/(nPts - 1);
  fn = Function[{x}, Evaluate[invNum /. t -> x]];
  ys = Table[
    val = Quiet[Re[N[fn[SetPrecision[tt, 30]], 30]]];
    If[NumericQ[val], val = Chop[val, 10^-200]];
    If[NumericQ[val] && Abs[val] <= 10^9, SetPrecision[val, MachinePrecision], $Failed],
    {tt, ts}];
  pares = If[!AllTrue[ys, NumericQ], {}, MapThread[{#1, #2} &, {ts, Chop[ys, 10^-12]}]];
  saida = <|
    "Rotulo" -> rot["Rotulo"],
    "RotuloTeX" -> rot["RotuloTeX"],
    "Expressao" -> ToString[inv + delta, InputForm],
    "ExpressaoTeX" -> ToString[inv + delta, TeXForm],
    "Forma" -> If[exato, "exata", "numerica"]
  |>;
  If[delta =!= 0,
    saida["Impulso"] = ToString[delta, InputForm];
    saida["ImpulsoTeX"] = ToString[delta, TeXForm]
  ];
  saida["Amostras"] = pares;
  saida
];

inversaS[expr_] := Module[{f, num, den, q, r, polos, exato, inv, delta},
  f = Together[expr];
  num = Numerator[f]; den = Denominator[f];
  If[!coefRacionaisQ[num] || !coefRacionaisQ[den], Return[$Failed]];
  {q, r} = PolynomialQuotientRemainder[num, den, s];
  polos = If[Exponent[den, s] >= 1, polosDe[den], {}];
  {inv, exato} = Reap[If[r === 0, 0, termosTempo[polos, r, den, "disp"]]];
  exato = (exato === {});
  inv = limparNumeros[inv];
  delta = If[q === 0, 0, Expand[Sum[Coefficient[q, s, j]*Derivative[j][DiracDelta][t], {j, 0, Exponent[q, s]}]]];
  {inv, delta, exato}
];

agruparProporcionais[termos_List] := Module[{grupos = {}, achou, r},
  Do[
    achou = False;
    Do[
      If[!achou,
        r = Together[tm[[2]]/grupos[[g, 2]]];
        If[FreeQ[r, s], grupos[[g, 1]] += r*tm[[1]]; achou = True]],
      {g, Length[grupos]}];
    If[!achou, AppendTo[grupos, {tm[[1]], tm[[2]]}]],
    {tm, termos}];
  grupos
];

formaSimb[expr_, syms_List] := Module[{f = Together[expr], num, den, c1, c3, grupos},
  num = Expand[Numerator[f]]; den = Denominator[f];
  c1 = TimeConstrained[Factor[f], 3, f];
  c3 = TimeConstrained[
    grupos = agruparProporcionais[Map[{Times @@ (syms^#[[1]]), #[[2]]} &, CoefficientRules[num, syms]]];
    Total[Map[Module[{cl = conteudoPositivo[Expand[#[[1]]]]}, Factor[cl[[1]]*#[[2]]]*cl[[2]]] &, grupos]]/Factor[den],
    3, f];
  If[LeafCount[c1] < 0.8*LeafCount[c3], c1, c3]
];

conteudoPositivo[e_] := Module[{ft = FactorTermsList[e], c, resto},
  c = First[ft]; resto = Times @@ Rest[ft];
  If[c < 0, {-c, -resto}, {c, resto}]
];

tempoSimb[expr_, syms_List] := Module[
  {f, den, termos, grupos = {}, achou, inv, a, b, candA, candB, delta, exato = True, res, ft, partes},
  f = Together[expr];
  den = Denominator[f];
  If[!FreeQ[den, Alternatives @@ syms],
    inv = TimeConstrained[Quiet[InverseLaplaceTransform[f, s, t]], 4, $Failed];
    If[inv === $Failed || !FreeQ[inv, InverseLaplaceTransform], Return[$Failed]];
    inv = TimeConstrained[Simplify[inv], 3, inv];
    delta = Expand[inv];
    delta = If[Head[delta] === Plus, Select[delta, !FreeQ[#, DiracDelta] &], If[FreeQ[delta, DiracDelta], 0, delta]];
    Return[{inv, delta, True}]
  ];
  termos = Map[{Times @@ (syms^#[[1]]), #[[2]]/den} &, CoefficientRules[Expand[Numerator[f]], syms]];
  grupos = agruparProporcionais[termos];
  partes = Map[Module[{L, cst, lp, r},
      {cst, lp} = conteudoPositivo[Expand[#[[1]]]];
      r = inversaS[cst*#[[2]]];
      If[r === $Failed, Return[$Failed, Module]];
      If[!r[[3]], exato = False];
      {a, b} = {r[[1]], r[[2]]};
      If[r[[3]] && a =!= 0 && Head[a] === Plus,
        ft = conteudoPositivo[a];
        If[ft[[1]] =!= 1, {lp, a, b} = {ft[[1]]*lp, ft[[2]], b/ft[[1]]}]];
      {lp, a, b}] &, grupos];
  If[MemberQ[partes, $Failed], Return[$Failed]];
  candA = Total[Map[#[[1]]*(#[[2]] + #[[3]]) &, partes]];
  candB = Collect[Expand[Total[Map[#[[1]]*(#[[2]] + #[[3]]) &, partes]]], {E^_, Cos[_], Sin[_], DiracDelta[_], Derivative[_][DiracDelta][_]}, Factor];
  res = If[exato && LeafCount[candB] < LeafCount[candA], candB, candA];
  delta = Total[Map[#[[1]]*#[[3]] &, partes]];
  {res, delta, exato}
];

resultadoSimbolicoP[local_String, expr_, unidade_String, rotS_Association, rotT_Association] := Module[{syms, nomes, simp, item, tm, tempo},
  nomes = simbolosEm[expr];
  syms = $simbS /@ nomes;
  simp = formaSimb[expr, syms];
  item = <|
    "Local" -> local,
    "ValorNumerico" -> rInput[simp],
    "Expressao" -> rInput[simp],
    "ExpressaoTeX" -> rTeX[simp],
    "Unidade" -> unidade,
    "Rotulo" -> rotS["Rotulo"],
    "RotuloTeX" -> rotS["RotuloTeX"],
    "Simbolos" -> nomes
  |>;
  tm = TimeConstrained[tempoSimb[simp, syms], 6, $Failed];
  If[ListQ[tm],
    tempo = <|
      "Rotulo" -> rotT["Rotulo"],
      "RotuloTeX" -> rotT["RotuloTeX"],
      "Expressao" -> rInput[tm[[1]]],
      "ExpressaoTeX" -> rTeX[tm[[1]]],
      "Forma" -> "simbolica",
      "FormaCoeficientes" -> If[tm[[3]], "exata", "numerica"],
      "Simbolos" -> nomes,
      "Nota" -> "Gráfico indisponível: há parâmetros simbólicos."
    |>;
    If[tm[[2]] =!= 0,
      tempo["Impulso"] = rInput[tm[[2]]];
      tempo["ImpulsoTeX"] = rTeX[tm[[2]]]
    ];
    tempo["Amostras"] = {};
    item["Tempo"] = tempo
  ];
  item
];

resultadoSimbolico[local_String, expr_, unidade_String, rotS_Association, rotT_Association] := Module[{simp, item, tempo},
  If[simbolosEm[expr] =!= {}, Return[resultadoSimbolicoP[local, expr, unidade, rotS, rotT]]];
  simp = formaS[expr];
  item = <|
    "Local" -> local,
    "ValorNumerico" -> ToString[simp, InputForm],
    "Expressao" -> ToString[simp, InputForm],
    "ExpressaoTeX" -> ToString[simp, TeXForm],
    "Unidade" -> unidade,
    "Rotulo" -> rotS["Rotulo"],
    "RotuloTeX" -> rotS["RotuloTeX"]
  |>;
  tempo = TimeConstrained[tempoDominio[simp, rotT], 6, Null];
  If[AssociationQ[tempo], item["Tempo"] = tempo];
  item
];

constanteFmt[x_] := Module[{v = Simplify[x]},
  <|
    "Valor" -> ToString[arred[v], InputForm],
    "ValorTeX" -> ToString[arred[v], TeXForm],
    "ValorNumerico" -> sig4[N[v]],
    "Exato" -> ToString[v, InputForm],
    "ExatoTeX" -> ToString[v, TeXForm]
  |>
];

caracteristicaS[eqs_List, vars_List, components_List] := Module[
  {mat, matPoly, nC, det, P, cl, k0, lc, monico, polos, tau, ord, estavel, estabilidade, blocoInstavelQ, res, c0, c1, c2, wn, zeta, regime},
  mat = Normal[CoefficientArrays[eqs, vars][[2]]];
  matPoly = Map[If[FreeQ[#, Power[s, _?Negative]], #, Together[s*#]] &, mat];
  nC = Count[components, c_ /; Lookup[c, "Tipo", ""] == "Capacitor"];
  det = Together[Det[mat]*s^nC];
  P = Expand[Numerator[det]];
  If[P === 0 || !PolynomialQ[P, s], Return[Null]];
  cl = CoefficientList[P, s];
  k0 = 0;
  cl = cl*(LCM @@ Denominator[cl]);
  cl = cl/(GCD @@ cl);
  If[Last[cl] < 0, cl = -cl];
  P = cl . s^Range[0, Length[cl] - 1];
  lc = Last[cl];
  ord = Exponent[P, s];
  monico = Expand[P/lc];
  If[!AllTrue[CoefficientList[monico, s], simplesQ], monico = Map[sig4, CoefficientList[monico, s]] . s^Range[0, ord]];
  ord = Exponent[P, s];
  polos = If[ord >= 1, polosDe[P], {}];
  blocoInstavelQ[{p_, m_}] := Module[{rk, nul},
    If[m < 2, Return[False]];
    rk = If[gaussRacionalQ[p], MatrixRank[matPoly /. s -> p], MatrixRank[N[matPoly /. s -> p], Tolerance -> 10^-9]];
    nul = Length[matPoly] - rk;
    nul < m
  ];
  estabilidade = Which[
    AnyTrue[polos, N[Re[#[[1]]]] > 10^-10 || (Abs[N[Re[#[[1]]]]] <= 10^-10 && blocoInstavelQ[#]) &], "instável",
    AnyTrue[polos, Abs[N[Re[#[[1]]]]] <= 10^-10 &], "marginalmente estável",
    True, "estável"
  ];
  estavel = (estabilidade === "estável");
  tau = Cases[polos, {p_, _} /; Im[p] == 0 && N[p] < 0 :> Module[{tv = -1/p},
    <|
      "Polo" -> ToString[arred[p], InputForm],
      "Valor" -> ToString[arred[tv], InputForm],
      "ValorTeX" -> ToString[arred[tv], TeXForm],
      "ValorNumerico" -> sig4[N[tv]]
    |>]];
  res = <|
    "Determinante" -> ToString[P, InputForm],
    "DeterminanteTeX" -> ToString[P, TeXForm],
    "DeterminanteMonico" -> ToString[monico, InputForm],
    "DeterminanteMonicoTeX" -> ToString[monico, TeXForm],
    "PolosNaOrigemRemovidos" -> k0,
    "Ordem" -> ord,
    "Polos" -> Map[<|
      "Valor" -> ToString[arred[#[[1]]], InputForm],
      "ValorTeX" -> ToString[arred[#[[1]]], TeXForm],
      "Re" -> sig4[N[Re[#[[1]]]]],
      "Im" -> sig4[N[Im[#[[1]]]]],
      "Multiplicidade" -> #[[2]]
    |> &, polos],
    "ConstantesDeTempo" -> tau,
    "Estavel" -> estavel,
    "Estabilidade" -> estabilidade
  |>;
  If[ord == 2,
    {c0, c1, c2} = cl;
    If[c0 > 0 && c2 > 0,
      wn = Sqrt[c0/c2];
      zeta = c1/(2*Sqrt[c0*c2]);
      regime = Which[zeta < 0, "instável", zeta == 0, "não amortecido", zeta < 1, "subamortecido", zeta == 1, "criticamente amortecido", True, "superamortecido"];
      res["FrequenciaNatural"] = constanteFmt[wn];
      res["Amortecimento"] = constanteFmt[zeta];
      res["Regime"] = regime
    ]
  ];
  res
];

respostaDominioS[eqs_List, subs_List, solSym_List, nodes_List, currentVars_List, components_List] := Module[
  {resultados, aviso, nF, nP, nX, vars, carac, id},
  resultados = Flatten[{
    Table[
      id = ToString[n];
      resultadoSimbolico["Nó " <> id, v[n] /. solSym[[1]], "V",
        <|"Rotulo" -> "V_" <> id <> "(s)", "RotuloTeX" -> "V_{" <> id <> "}(s)"|>,
        rotuloTempo["v", id]],
      {n, nodes}],
    Table[
      id = ToString[cv[[1]]];
      resultadoSimbolico["Corrente " <> id, cv /. solSym[[1]], "A",
        <|"Rotulo" -> "I_" <> id <> "(s)", "RotuloTeX" -> "I_{" <> StringReplace[id, "_" -> ","] <> "}(s)"|>,
        rotuloTempo["i", id]],
      {cv, currentVars}]
  }];
  vars = Join[Table[v[n], {n, nodes}], currentVars];
  carac = TimeConstrained[Quiet[caracteristicaS[eqs, vars, components]], 5, Null];
  aviso = "";
  nF = Count[components, c_ /; MemberQ[{"VoltageSource", "CurrentSource"}, c["Tipo"]]];
  nP = Count[components, c_ /; MemberQ[{"Resistor", "Capacitor", "Inductor"}, c["Tipo"]]];
  nX = Length[components] - nF - nP;
  If[nF != 1 || nP < 2 || nP > 3 || nX > 0,
    aviso = "Escopo inicial do modo s: uma fonte independente e dois ou três componentes R, L ou C. O sistema foi resolvido mesmo assim."
  ];
  <|
    "Modo" -> "S",
    "Equacoes" -> Table[rInput[eq], {eq, eqs}],
    "EquacoesTeX" -> Table[rTeX[eq], {eq, eqs}],
    "Superposicao" -> {},
    "Substituicoes" -> subs,
    "Resultados" -> resultados,
    "Caracteristica" -> If[AssociationQ[carac], carac, Null],
    If[simbolosEm[eqs] === {}, Nothing, "Simbolos" -> simbolosEm[eqs]],
    If[simbolosEm[eqs] === {}, Nothing, "NotaSimbolica" -> "Gráfico indisponível: há parâmetros simbólicos."],
    "NosLista" -> nodes,
    If[aviso === "", Nothing, "Aviso" -> aviso]
  |>
];

camposUsados[tipo_, modo_] := Switch[tipo,
  "Resistor" | "VCVS" | "VCCS" | "CCVS" | "CCCS", {"Valor"},
  "VoltageSource" | "CurrentSource", Which[modo == "AC", {"Modulo", "Fase"}, modo == "S", {}, True, {"Valor"}],
  "Capacitor" | "Inductor", If[modo == "AC" || modo == "S", {"Valor"}, {}],
  "Transformer", {"Razao"},
  _, {}
];

trechoS[v_] := Module[{x = If[StringQ[v], v, ToString[v, InputForm]]},
  If[StringLength[x] > 40, StringTake[x, 40] <> "…", x]
];

erroCampo[nome_, tipo_, campo_, v_, modo_] := Which[
  MissingQ[v], "O componente " <> nome <> " (" <> tipo <> ") está sem o campo " <> campo <> ".",
  v === Null || (StringQ[v] && StringTrim[v] === ""), "O campo " <> campo <> " do componente " <> nome <> " (" <> tipo <> ") está vazio.",
  True, "O campo " <> campo <> " do componente " <> nome <> " (" <> tipo <> ") não é um número válido: \"" <> trechoS[v] <> "\". Use um número (ex.: 100, 4.7, 1e-6) ou uma conta simples com números (ex.: 2*50, 1/3, 10^3)" <> If[modo == "S", "", "; nomes e funções não são aceitos nos modos DC e AC"] <> "."
];

validarCampos[components_List, modo_, config_] := Module[{erros = {}, nome, tipo, v, val, ok, lap, fVal},
  If[modo == "AC" && KeyExistsQ[config, "Frequencia"],
    fVal = valorSeguro[config["Frequencia"]];
    Which[
      !NumericQ[fVal], AppendTo[erros, "O campo Frequencia da configuração não é um número válido: \"" <> trechoS[config["Frequencia"]] <> "\"."],
      N[fVal] <= 0, AppendTo[erros, "A frequência no modo AC deve ser maior que zero (recebido: " <> trechoS[config["Frequencia"]] <> ")."]
    ]
  ];
  Do[
    If[!AssociationQ[comp], AppendTo[erros, "Há um item do Netlist que não é um componente válido."]; Continue[]];
    nome = ToString[Lookup[comp, "Componente", "sem nome"]];
    tipo = ToString[Lookup[comp, "Tipo", ""]];
    Do[
      v = Lookup[comp, campo, Missing["KeyAbsent", campo]];
      val = If[modo == "S", valorExato[v], valorSeguro[v]];
      ok = If[modo == "S", NumericQ[val] && !MissingQ[v], NumericQ[val]];
      If[!ok,
        AppendTo[erros, erroCampo[nome, tipo, campo, v, modo]],
        Which[
          tipo == "Resistor" && campo == "Valor" && N[val] == 0,
            AppendTo[erros, "O resistor " <> nome <> " não pode ter resistência igual a zero (R = 0). Para curto-circuito, conecte os terminais ao mesmo nó."],
          tipo == "Capacitor" && campo == "Valor" && (modo == "AC" || modo == "S") && N[val] <= 0,
            AppendTo[erros, "O capacitor " <> nome <> " deve ter capacitância maior que zero (C > 0)."],
          tipo == "Inductor" && campo == "Valor" && (modo == "AC" || modo == "S") && N[val] <= 0,
            AppendTo[erros, "O indutor " <> nome <> " deve ter indutância maior que zero (L > 0)."],
          tipo == "Transformer" && campo == "Razao" && N[val] == 0,
            AppendTo[erros, "O transformador " <> nome <> " não pode ter razão igual a zero."]
        ]
      ],
      {campo, camposUsados[tipo, modo]}];
    If[modo =!= "S" && MemberQ[{"CCVS", "CCCS"}, tipo],
      v = StringTrim[ToString[Lookup[comp, "Alvo", ""]]];
      Which[
        v == "" || v == "Null", AppendTo[erros, "A fonte " <> nome <> " (" <> If[tipo == "CCVS", "H", "F"] <> ") está sem referência de controle. Informe o Alvo: o nome do componente cuja corrente comanda essa fonte."],
        !MemberQ[components, c_ /; AssociationQ[c] && ToString[Lookup[c, "Componente", ""]] == v && c =!= comp], AppendTo[erros, "A fonte " <> nome <> " (" <> If[tipo == "CCVS", "H", "F"] <> ") aponta para \"" <> trechoS[v] <> "\", mas não há componente com esse nome. A referência de controle não foi resolvida."]
      ]
    ];
    If[modo == "S" && MemberQ[{"VoltageSource", "CurrentSource"}, tipo],
      lap = Lookup[comp, "Laplace", <||>];
      If[!AssociationQ[lap], lap = <||>];
      v = Lookup[comp, "Valor", Missing["KeyAbsent", "Valor"]];
      If[!KeyExistsQ[lap, "Amplitude"] && !MissingQ[v] && lerValorS[v] === $Failed,
        AppendTo[erros, erroCampo[nome, tipo, "Valor", v, modo]]]
    ],
    {comp, components}];
  erros
];

processCircuitBase[payloadStr_String]:=Module[{result,payload,config,components,modo,freq,omega,nodes,eqs,vars,solSym,currentVars,response,pv,compVal,srcVal,n1,n2,ctrl1,ctrl2,indepSources,stepEqs,stepSol,superposicao,hasDependentOrReactive,subs,v0,i0,errosS},Clear[v,i];
result=Catch[payload=Check[ImportString[payloadStr,"RawJSON"],Throw[<|"Erro"->"Falha ao ler JSON."|>]];
If[!KeyExistsQ[payload,"Config"]||!KeyExistsQ[payload,"Netlist"],Throw[<|"Erro"->"Formato de payload inválido (Falta Config ou Netlist)."|>]];
config=payload["Config"];
components=payload["Netlist"];
modo=config["Modo"];If[modoDominioSQ[modo],modo="S"];pv=If[modo=="S",valorExato,valorSeguro];
If[!ListQ[components]||Length[components]==0,Throw[<|"Erro"->"O circuito está vazio."|>]];If[modo=="S",Clear[s,t];$simbS=<||>;errosS=Join[validarDominioS[components],validarCampos[components,modo,config]];If[errosS=!={},Throw[<|"Erro"->StringRiffle[errosS," "]|>]]];If[modo=!="S",errosS=validarCampos[components,modo,config];If[errosS=!={},Throw[<|"Erro"->StringRiffle[errosS," "]|>]]];
freq=If[KeyExistsQ[config,"Frequencia"],valorSeguro[config["Frequencia"]],60];
omega=2*Pi*freq;
nodes=Check[DeleteDuplicates[Flatten[Map[#["Nos"]&,components]]],Throw[<|"Erro"->"Falha na extração dos nós."|>]];
nodes=Select[nodes,#!=0&];
eqs={};currentVars={};subs={};v[0]=0;
Check[Do[AppendTo[eqs,Sum[If[comp["Tipo"]=="Transformer",If[comp["Nos"][[1]]==n,i[comp["Componente"]<>"_p"],0]+If[comp["Nos"][[2]]==n,-i[comp["Componente"]<>"_p"],0]+If[comp["Nos"][[3]]==n,i[comp["Componente"]<>"_s"],0]+If[comp["Nos"][[4]]==n,-i[comp["Componente"]<>"_s"],0],If[comp["Nos"][[1]]==n,i[comp["Componente"]],0]+If[comp["Nos"][[2]]==n,-i[comp["Componente"]],0]],{comp,components}]==0],{n,nodes}],Throw[<|"Erro"->"Falha na montagem da LCK."|>]];
Check[Do[n1=comp["Nos"][[1]];n2=comp["Nos"][[2]];
Switch[comp["Tipo"],"Resistor",compVal=pv[comp["Valor"]];AppendTo[eqs,v[n1]-v[n2]==compVal*i[comp["Componente"]]];AppendTo[currentVars,i[comp["Componente"]]],"VoltageSource",srcVal=If[modo=="AC",pv[comp["Modulo"]]*Exp[I*pv[comp["Fase"]]*Degree],If[modo=="S",laplaceFonte[comp],pv[comp["Valor"]]]];AppendTo[eqs,v[n1]-v[n2]==srcVal];AppendTo[currentVars,i[comp["Componente"]]],"CurrentSource",srcVal=If[modo=="AC",pv[comp["Modulo"]]*Exp[I*pv[comp["Fase"]]*Degree],If[modo=="S",laplaceFonte[comp],pv[comp["Valor"]]]];AppendTo[eqs,i[comp["Componente"]]==srcVal];AppendTo[currentVars,i[comp["Componente"]]],"Capacitor",compVal=pv[comp["Valor"]];If[modo=="AC",AppendTo[eqs,v[n1]-v[n2]==(1/(I*omega*compVal))*i[comp["Componente"]]],If[modo=="S",v0=numeroCondicao[comp,"Capacitor"];AppendTo[eqs,v[n1]-v[n2]==i[comp["Componente"]]/(s*compVal)+v0/s];AppendTo[subs,<|"Componente"->comp["Componente"],"Tipo"->"Capacitor","Impedancia"->"1/(s*C)","FonteSerie"->"v(0)/s","CondicaoInicial"->textoS[v0]|>],AppendTo[eqs,i[comp["Componente"]]==0]]];AppendTo[currentVars,i[comp["Componente"]]],"Inductor",compVal=pv[comp["Valor"]];If[modo=="AC",AppendTo[eqs,v[n1]-v[n2]==(I*omega*compVal)*i[comp["Componente"]]],If[modo=="S",i0=numeroCondicao[comp,"Inductor"];AppendTo[eqs,v[n1]-v[n2]==(s*compVal)*i[comp["Componente"]]-compVal*i0];AppendTo[subs,<|"Componente"->comp["Componente"],"Tipo"->"Inductor","Impedancia"->"s*L","FonteSerie"->"-L*i(0)","CondicaoInicial"->textoS[i0]|>],AppendTo[eqs,v[n1]-v[n2]==0]]];AppendTo[currentVars,i[comp["Componente"]]],"VCVS",compVal=pv[comp["Valor"]];ctrl1=comp["Nos"][[3]];ctrl2=comp["Nos"][[4]];AppendTo[eqs,v[n1]-v[n2]==compVal*(v[ctrl1]-v[ctrl2])];AppendTo[currentVars,i[comp["Componente"]]],"VCCS",compVal=pv[comp["Valor"]];ctrl1=comp["Nos"][[3]];ctrl2=comp["Nos"][[4]];AppendTo[eqs,i[comp["Componente"]]==compVal*(v[ctrl1]-v[ctrl2])];AppendTo[currentVars,i[comp["Componente"]]],"CCVS",compVal=pv[comp["Valor"]];AppendTo[eqs,v[n1]-v[n2]==compVal*i[comp["Alvo"]]];AppendTo[currentVars,i[comp["Componente"]]],"CCCS",compVal=pv[comp["Valor"]];AppendTo[eqs,i[comp["Componente"]]==compVal*i[comp["Alvo"]]];AppendTo[currentVars,i[comp["Componente"]]],"Transformer",compVal=pv[comp["Razao"]];AppendTo[eqs,v[n1]-v[n2]==compVal*(v[comp["Nos"][[3]]]-v[comp["Nos"][[4]]])];AppendTo[eqs,i[comp["Componente"]<>"_s"]==-compVal*i[comp["Componente"]<>"_p"]];AppendTo[currentVars,i[comp["Componente"]<>"_p"]];AppendTo[currentVars,i[comp["Componente"]<>"_s"]]],{comp,components}],Throw[<|"Erro"->"Falha nas equações dos componentes."|>]];
vars=Join[Table[v[n],{n,nodes}],currentVars];
solSym=Check[Solve[eqs,vars],Throw[<|"Erro"->"Falha na resolução da matriz."|>]];If[modo=="S"&&Length[solSym]>0&&!FreeQ[solSym[[1]],C],Throw[<|"Erro"->"Sistema singular. Frequência de ressonância perigosa ou curto."|>]];
If[Length[solSym]>0, indepSources=Select[components,#["Tipo"]=="VoltageSource"||#["Tipo"]=="CurrentSource"&];
hasDependentOrReactive=Length[Select[components,MemberQ[{"VCVS","VCCS","CCVS","CCCS","Capacitor","Inductor","Transformer"},#["Tipo"]]&]]>0;
superposicao={};
If[modo=!="S"&&!hasDependentOrReactive&&Length[indepSources]>1,Do[stepEqs={};
Do[AppendTo[stepEqs,Sum[Which[comp["Nos"][[1]]==n,i[comp["Componente"]],comp["Nos"][[2]]==n,-i[comp["Componente"]],True,0],{comp,components}]==0],{n,nodes}];
Do[Switch[comp["Tipo"],"Resistor",compVal=pv[comp["Valor"]];AppendTo[stepEqs,v[comp["Nos"][[1]]]-v[comp["Nos"][[2]]]==compVal*i[comp["Componente"]]],"VoltageSource",srcVal=If[modo=="AC",pv[comp["Modulo"]]*Exp[I*pv[comp["Fase"]]*Degree],If[modo=="S",laplaceFonte[comp],pv[comp["Valor"]]]];If[comp["Componente"]==src["Componente"],AppendTo[stepEqs,v[comp["Nos"][[1]]]-v[comp["Nos"][[2]]]==srcVal],AppendTo[stepEqs,v[comp["Nos"][[1]]]-v[comp["Nos"][[2]]]==0]],"CurrentSource",srcVal=If[modo=="AC",pv[comp["Modulo"]]*Exp[I*pv[comp["Fase"]]*Degree],If[modo=="S",laplaceFonte[comp],pv[comp["Valor"]]]];If[comp["Componente"]==src["Componente"],AppendTo[stepEqs,i[comp["Componente"]]==srcVal],AppendTo[stepEqs,i[comp["Componente"]]==0]]],{comp,components}];
stepSol=Solve[stepEqs,vars];
If[Length[stepSol]>0,AppendTo[superposicao,<|"FonteAtiva"->src["Componente"],"ResultadosParciais"->Table[formatResult[v[n]/. stepSol[[1]],modo],{n,nodes}]|>]],{src,indepSources}]];
response=If[modo=="S",respostaDominioS[eqs,subs,solSym,nodes,currentVars,components],<|"Equacoes"->Table[cleanTeX[eq],{eq,eqs}],"Superposicao"->superposicao, "Resultados"->Flatten[{Table[<|"Local"->"Nó "<>ToString[n],"ValorNumerico"->formatResult[v[n]/. solSym[[1]],modo],"Unidade"->"V"|>,{n,nodes}],Table[<|"Local"->"Corrente "<>ToString[cv[[1]]],"ValorNumerico"->formatResult[cv/. solSym[[1]],modo],"Unidade"->"A"|>,{cv,currentVars}]}],"NosLista"->nodes|>];
response,Throw[<|"Erro"->"Sistema singular. Frequência de ressonância perigosa ou curto."|>]]];
Module[{saida = Quiet[ExportString[result, "JSON"]]}, If[StringQ[saida], saida, ExportString[<|"Erro" -> "Falha interna ao montar a resposta. Verifique o circuito."|>, "JSON"]]]];

$phP = {};
novoP[tex_String, txt_String, pre_String : "aapp"] := Module[{nome = pre <> IntegerString[Length[$phP] + 1, 10, 3], sym},
  sym = Symbol["Global`" <> nome]; ClearAll @@ {nome};
  AppendTo[$phP, {nome, tex, txt, sym}]; sym];
texP[e_] := StringReplace[rTeX[e], Join[Thread[("\\text{" <> # <> "}" &) /@ $phP[[All, 1]] -> $phP[[All, 2]]], Thread[$phP[[All, 1]] -> $phP[[All, 2]]]]];
coefTeX[c_, x_] := Which[c === 1, texP[x], c === -1, "-" <> texP[x], True, texP[x] <> "\\left(" <> texP[c] <> "\\right)"];
txtP[e_] := StringReplace[rInput[e], Thread[$phP[[All, 1]] -> $phP[[All, 3]]]];
subP[nome_String] := Module[{m = StringCases[nome, RegularExpression["^([A-Za-z]+)(.*)$"] -> {"$1", "$2"}]},
  If[m === {} || m[[1, 2]] === "", nome, m[[1, 2]]]];
matTeX[m_] := "\\begin{pmatrix}" <> StringRiffle[StringRiffle[texP /@ #, " & "] & /@ m, " \\\\ "] <> "\\end{pmatrix}";
vetTeX[v_] := matTeX[List /@ v];
somaTeX[termos_List] := Module[{out = ""},
  Do[Module[{t = texP[x]},
     out = out <> Which[out === "", t, StringStartsQ[t, "-"], " " <> t, True, " + " <> t]], {x, termos}];
  If[out === "", "0", out]];
linhaReorg[coefs_, xs_, rhs_] := Module[{p = {}},
  Do[If[coefs[[k]] =!= 0, AppendTo[p, coefTeX[coefs[[k]], xs[[k]]]]], {k, Length[xs]}];
  StringReplace[StringRiffle[p, " + "], "+ -" -> "- "] <> " = " <> texP[rhs]];
gainLetra = <|"CCCS" -> "\\beta", "VCCS" -> "g", "VCVS" -> "\\mu", "CCVS" -> "r"|>;
gainTxt = <|"CCCS" -> "β", "VCCS" -> "g", "VCVS" -> "μ", "CCVS" -> "r"|>;

passosS[components_List] := Catch[Module[
  {nodes, porNome, par = <||>, num = <||>, ic = <||>, icNum = <||>, E0, xs = {}, xLabel = <||>, unk = <||>, fonteS = <||>,
   corr, eNo, linhas = {}, terms, eqsS, eqsN, cas, M, b, Mn, bn, xsList, det, detN, raizes, k0, sol, polosSol, grupos,
   detIgual, igualRules, passos = {}, conv = {}, sinais = {}, nRot, txtRaizes, solTxt, tipoX, cccsCiclo = {}, cccsNoCicloQ},
  $phP = {};
  If[AnyTrue[components, Lookup[#, "Tipo", ""] == "Transformer" &], Throw[Missing["Transformador ainda não suportado nos passos."]]];
  porNome = Association[(#["Componente"] -> #) & /@ components];
  nodes = Select[DeleteDuplicates[Flatten[#["Nos"] & /@ components]], # =!= 0 &];
  E0[n_] := If[n === 0, 0, Lookup[unk, Key[{"no", n}]]];
  Do[unk[{"no", n}] = novoP["E_{" <> ToString[n] <> "}", "E" <> ToString[n], "zzpp"]; AppendTo[xs, unk[{"no", n}]];
     xLabel[unk[{"no", n}]] = {"Nó " <> ToString[n], "V_" <> ToString[n] <> "(s)", "tensão do nó " <> ToString[n]}, {n, nodes}];
  cccsNoCicloQ[nm0_String] := Module[{cur = nm0, vis = {}, nxt},
     While[KeyExistsQ[porNome, cur] && porNome[cur]["Tipo"] == "CCCS",
       If[MemberQ[vis, cur], Return[cur === nm0]];
       AppendTo[vis, cur];
       nxt = Lookup[porNome[cur], "Alvo", ""];
       If[!StringQ[nxt] || nxt === "", Return[False]];
       cur = nxt];
     False];
  cccsCiclo = Select[Map[#["Componente"] &, Select[components, #["Tipo"] == "CCCS" &]], cccsNoCicloQ];
  Do[With[{nm = c["Componente"], tp = c["Tipo"]},
     If[MemberQ[{"Inductor", "VoltageSource", "VCVS", "CCVS"}, tp] || (tp == "CCCS" && MemberQ[cccsCiclo, nm]),
       unk[nm] = novoP["I_{" <> nm <> "}", "I_" <> nm, "zzpp"]; AppendTo[xs, unk[nm]];
       xLabel[unk[nm]] = {"Corrente " <> nm, "I_" <> nm <> "(s)", "corrente em " <> nm}]], {c, components}];
  Do[With[{nm = c["Componente"], tp = c["Tipo"]},
     Switch[tp,
       "Resistor", par[nm] = novoP["G_{" <> subP[nm] <> "}", "G" <> subP[nm]]; num[nm] = 1/valorExato[c["Valor"]],
       "Capacitor", par[nm] = novoP["C_{" <> subP[nm] <> "}", "C" <> subP[nm]]; num[nm] = valorExato[c["Valor"]];
         ic[nm] = novoP["v_{" <> nm <> "}(0^-)", "v_" <> nm <> "(0-)"]; icNum[nm] = numeroCondicao[c, "Capacitor"],
       "Inductor", par[nm] = novoP["L_{" <> subP[nm] <> "}", "L" <> subP[nm]]; num[nm] = valorExato[c["Valor"]];
         ic[nm] = novoP["i_{" <> nm <> "}(0^-)", "i_" <> nm <> "(0-)"]; icNum[nm] = numeroCondicao[c, "Inductor"],
       "VoltageSource" | "CurrentSource", fonteS[nm] = novoP[If[tp == "VoltageSource", "V", "J"] <> "_{" <> nm <> "}(s)", If[tp == "VoltageSource", "V", "J"] <> "_" <> nm <> "(s)"];
         num[nm] = laplaceFonte[c],
       "CCCS" | "VCCS" | "VCVS" | "CCVS", par[nm] = novoP[gainLetra[tp] <> "_{" <> subP[nm] <> "}", gainTxt[tp] <> subP[nm]]; num[nm] = valorExato[c["Valor"]],
       _, Throw[Missing["Tipo não suportado: " <> ToString[tp]]]]], {c, components}];
  corr[nm_String, vis_List : {}] := Module[{c = porNome[nm], a, b2},
    If[MemberQ[cccsCiclo, nm], Return[unk[nm]]];
    If[MemberQ[vis, nm], Throw[Missing["Ciclo de dependência de corrente em " <> nm <> "."]]];
    {a, b2} = c["Nos"][[1 ;; 2]];
    Switch[c["Tipo"],
      "Resistor", par[nm] (E0[a] - E0[b2]),
      "Capacitor", s par[nm] (E0[a] - E0[b2]) - par[nm] ic[nm],
      "CurrentSource", fonteS[nm],
      "CCCS", par[nm] corr[c["Alvo"], Append[vis, nm]],
      "VCCS", par[nm] (E0[c["Nos"][[3]]] - E0[c["Nos"][[4]]]),
      _, unk[nm]]];
  Do[terms = {};
     Do[
       If[c["Nos"][[1]] === n, AppendTo[terms, corr[c["Componente"]]]];
       If[c["Nos"][[2]] === n, AppendTo[terms, -corr[c["Componente"]]]],
       {c, components}];
     AppendTo[linhas, <|"Rotulo" -> "LCK no nó " <> ToString[n] <> " (correntes saindo do nó)", "Termos" -> terms, "Eq" -> (Total[terms] == 0)|>], {n, nodes}];
  Do[With[{nm = c["Componente"], a = c["Nos"][[1]], b2 = c["Nos"][[2]]},
     Switch[c["Tipo"],
       "Inductor", AppendTo[linhas, <|"Rotulo" -> "Ramo do indutor " <> nm, "Termos" -> {E0[a] - E0[b2], -s par[nm] unk[nm]}, "Eq" -> (E0[a] - E0[b2] - s par[nm] unk[nm] == -par[nm] ic[nm]), "RHS" -> -par[nm] ic[nm]|>],
       "VoltageSource", AppendTo[linhas, <|"Rotulo" -> "Ramo da fonte " <> nm, "Termos" -> {E0[a] - E0[b2]}, "Eq" -> (E0[a] - E0[b2] == fonteS[nm]), "RHS" -> fonteS[nm]|>],
       "VCVS", AppendTo[linhas, <|"Rotulo" -> "Ramo da fonte " <> nm, "Termos" -> {E0[a] - E0[b2], -par[nm] (E0[c["Nos"][[3]]] - E0[c["Nos"][[4]]])}, "Eq" -> (E0[a] - E0[b2] - par[nm] (E0[c["Nos"][[3]]] - E0[c["Nos"][[4]]]) == 0), "RHS" -> 0|>],
       "CCVS", AppendTo[linhas, <|"Rotulo" -> "Ramo da fonte " <> nm, "Termos" -> {E0[a] - E0[b2], -par[nm] corr[c["Alvo"]]}, "Eq" -> (E0[a] - E0[b2] - par[nm] corr[c["Alvo"]] == 0), "RHS" -> 0|>],
       "CCCS", If[MemberQ[cccsCiclo, nm], AppendTo[linhas, <|"Rotulo" -> "Ramo da fonte " <> nm, "Termos" -> {unk[nm], -par[nm] corr[c["Alvo"]]}, "Eq" -> (unk[nm] - par[nm] corr[c["Alvo"]] == 0), "RHS" -> 0|>]]]], {c, components}];
  eqsS = #["Eq"] & /@ linhas;
  cas = CoefficientArrays[eqsS /. (l_ == r_) :> l - r, xs];
  M = Simplify /@ Normal[cas[[2]]]; M = Map[Collect[Expand[#], s] &, M, {2}];
  b = Expand /@ (-Normal[cas[[1]]]);
  If[Length[cas] =!= 2, Throw[Missing["Sistema não linear?"]]];
  nRot = Join[Normal[par], Normal[fonteS]] /. Rule[k_, sym_] :> (sym -> num[k]);
  nRot = Join[nRot, KeyValueMap[#2 -> icNum[#1] &, ic]];
  Mn = Map[Together, M /. nRot, {2}]; bn = Together /@ (b /. nRot);
  If[Together[Det[Mn]] === 0, Throw[Missing["Sistema singular na formulação dos passos."]]];
  Do[With[{nm = c["Componente"], tp = c["Tipo"]},
    If[MemberQ[{"CCCS", "VCCS", "VCVS", "CCVS"}, tp],
      AppendTo[sinais, nm <> " (" <> tp <> ", Nos " <> ToString[c["Nos"][[1 ;; 2]]] <> ", Valor = " <> txtP[num[nm]] <> If[MemberQ[{"CCCS", "CCVS"}, tp], ", controle = corrente em " <> c["Alvo"], ""] <> ")" <>
        If[tp == "CCCS" || tp == "VCCS",
          ": entra na LCK do nó " <> ToString[c["Nos"][[1]]] <> " como +" <> gainTxt[tp] <> subP[nm] <> "·(controle), ou seja, com Valor = " <> txtP[num[nm]] <> " a fonte " <> If[TrueQ[N[num[nm]] < 0], "INJETA", "RETIRA"] <> " |Valor|·(controle) no nó " <> ToString[c["Nos"][[1]]] <> "." <>
            If[TrueQ[N[num[nm]] < 0] && c["Nos"][[2]] === 0, " No desenho com a seta apontando para o nó " <> ToString[c["Nos"][[1]]] <> " (a·i entrando no nó), isso corresponde a a = −" <> gainTxt[tp] <> subP[nm] <> " = " <> txtP[-num[nm]] <> ".", ""],
          ": a tensão Nos[1] − Nos[2] é igual a " <> gainTxt[tp] <> subP[nm] <> "·(controle)."]]]], {c, components}];
  conv = "Convenção do site: em cada componente a corrente positiva vai de Nos[1] para Nos[2] por dentro do componente (sai do nó Nos[1]). Para fontes dependentes de corrente (CCCS/VCCS), Valor positivo = corrente de Nos[1] para Nos[2] por dentro da fonte. Nas LCKs abaixo cada termo é a corrente que SAI do nó; a corrente do capacitor é sC(Ea − Eb) − C·v(0^-) e a do indutor é a incógnita I_L (com Ea − Eb = sL·I_L − L·i(0^-)).";
  AppendTo[passos, <|"Titulo" -> "0. Convenção de sinais", "Texto" -> StringRiffle[Prepend[sinais, conv], "\n"], "TeX" -> {}|>];
  AppendTo[passos, <|"Titulo" -> "1. Incógnitas",
    "Texto" -> "Tensões de nó (terra = nó 0) e as correntes extras da MNA: correntes dos indutores e das fontes de tensão (independentes e controladas, VCVS/CCVS). Correntes de controle de CCVS/CCCS são escritas em função dessas incógnitas (" <> StringRiffle[Cases[components, c_ /; MemberQ[{"CCCS", "CCVS"}, c["Tipo"]] :> c["Componente"] <> " usa a corrente de " <> c["Alvo"]], "; "] <> ").",
    "TeX" -> {"x = " <> vetTeX[xs]},
    "Incognitas" -> (txtP /@ xs)|>];
  AppendTo[passos, <|"Titulo" -> "2. Equação de cada incógnita (por extenso)",
    "Texto" -> "Uma LCK por nó e uma equação de ramo para cada corrente extra. Parâmetros simbólicos: G = 1/R, C, L, ganhos e condições iniciais.",
    "TeX" -> Table[ "\\text{" <> l["Rotulo"] <> ":}\\quad " <> somaTeX[l["Termos"]] <> " = " <> If[KeyExistsQ[l, "RHS"], texP[l["RHS"]], "0"], {l, linhas}]|>];
  AppendTo[passos, <|"Titulo" -> "3. Reorganizada por incógnita",
    "Texto" -> "Termos agrupados por incógnita; o que não multiplica incógnita (condições iniciais e fontes) vai para o lado direito.",
    "TeX" -> Table[linhaReorg[M[[k]], xs, b[[k]]], {k, Length[xs]}]|>];
  AppendTo[passos, <|"Titulo" -> "4. Forma matricial M(s)·x = b",
    "Texto" -> "Simbólica e depois com os valores do circuito.",
    "TeX" -> {matTeX[M] <> vetTeX[xs] <> " = " <> vetTeX[b], matTeX[Mn] <> vetTeX[xs] <> " = " <> vetTeX[bn]},
    "Valores" -> KeyValueMap[txtP[#2] <> " = " <> txtP[num[#1]] &, par]|>];
  det = Factor[Det[M]]; detN = Factor[Together[Det[Mn]]];
  grupos = Select[GatherBy[Select[components, MemberQ[{"Resistor", "Capacitor", "Inductor"}, #["Tipo"]] &], {#["Tipo"], num[#["Componente"]]} &], Length[#] > 1 &];
  igualRules = Flatten[Table[With[{l = Switch[g[[1, "Tipo"]], "Resistor", "G", "Capacitor", "C", "Inductor", "L"]},
       With[{sym = novoP[l, l]}, (par[#["Componente"]] -> sym) & /@ g]], {g, grupos}]];
  AppendTo[passos, <|"Titulo" -> "5. Determinante de M(s)",
    "Texto" -> "det M(s) fatorado, simbólico e numérico." <> If[igualRules === {}, "", " Também com os componentes de mesmo valor igualados (" <> StringRiffle[(txtP[#[[1]]] <> " = " <> txtP[#[[2]]]) & /@ igualRules, ", "] <> "), como numa conta à mão."],
    "TeX" -> DeleteCases[{"\\det M(s) = " <> texP[det], If[igualRules === {}, Null, "\\det M(s) = " <> texP[Factor[det /. igualRules]]], "\\det M(s) = " <> texP[detN]}, Null]|>];
  raizes = polosDe[Numerator[Together[detN]]];
  k0 = Total[Cases[raizes, {r_, m_} /; r === 0 :> m]];
  sol = Together /@ LinearSolve[Mn, bn];
  polosSol = Table[Module[{pp = polosDe[Denominator[sol[[k]]]]}, pp], {k, Length[xs]}];
  txtRaizes = Table[Module[{r = rr[[1]], m = rr[[2]], onde},
      onde = Pick[txtP /@ xs, AnyTrue[#[[All, 1]], Abs[N[# - r, 30]] < 10^-12 &] & /@ polosSol];
      If[gaussRacionalQ[r], "s = " <> txtP[r], "s ≈ " <> txtP[arred[r]]] <> " (multiplicidade " <> ToString[m] <> ")" <>
       If[r === 0, " — raiz na origem", ""] <> ": " <>
       If[onde === {}, "não aparece como polo de nenhuma incógnita nesta solução (cancela com o numerador).", "é polo de " <> StringRiffle[onde, ", "] <> "."]], {rr, raizes}];
  AppendTo[passos, <|"Titulo" -> "6. Frequências próprias (raízes de det M)",
    "Texto" -> StringRiffle[Join[txtRaizes,
      If[k0 > 0, {"Atenção: as raízes em s = 0 (multiplicidade " <> ToString[k0] <> ") devem ser lidas com cuidado. Nesta formulação os capacitores entram como admitâncias sC; um nó ligado só por capacitores, ou uma fonte controlada que anula a corrente de um indutor, deixa um fator s em det M(s). Esse s = 0 é uma raiz da equação característica da MNA, mas não é necessariamente um modo que aparece na resposta: só conta como frequência própria efetiva se continuar como polo depois da simplificação (veja acima). Além disso, polos s = 0 de E(s) podem vir da própria fonte degrau (1/s), e não do circuito."}, {}]], "\n"],
    "TeX" -> {"\\det M(s) = 0 \\;\\Rightarrow\\; " <> StringRiffle[("s = " <> texP[arred[#[[1]]]] <> If[#[[2]] > 1, "\\ (\\times " <> ToString[#[[2]]] <> ")", ""]) & /@ raizes, ",\\quad "]},
    "Raizes" -> (<|"Valor" -> txtP[arred[#[[1]]]], "Multiplicidade" -> #[[2]], "NaOrigem" -> (#[[1]] === 0)|> & /@ raizes)|>];
  AppendTo[passos, <|"Titulo" -> "7. Solução",
    "Texto" -> "x = M(s)^{-1} b. As respostas no tempo de cada incógnita estão em Resultados (mesmo Local).",
    "TeX" -> Table[texP[xs[[k]]] <> "(s) = " <> texP[formaS[sol[[k]]]], {k, Length[xs]}],
    "Ligacao" -> Table[<|"Incognita" -> txtP[xs[[k]]], "Local" -> xLabel[xs[[k]]][[1]], "Rotulo" -> xLabel[xs[[k]]][[2]]|>, {k, Length[xs]}]|>];
  $p8 = {xs, sol, xLabel};
  passos]];

processCircuit[payload_String] := Module[{t0 = AbsoluteTime[], r, a, comps, p, resta},
  r = processCircuitBase[payload];
  resta[] := Max[0.5, $segPrazoPassos - (AbsoluteTime[] - t0)];
  a = ImportString[r, "RawJSON"];
  If[!AssociationQ[a] || Lookup[a, "Modo", ""] =!= "S", Return[r]];
  comps = ImportString[payload, "RawJSON"]["Netlist"];
  $p8 = None;
  p = Quiet[TimeConstrained[passosS[comps], Min[20, resta[]], Missing["Tempo esgotado"]]];
  If[ListQ[p] && ListQ[$p8], AppendTo[p, Quiet[TimeConstrained[passo8[Sequence @@ $p8, a["Resultados"]], Min[30, resta[]], <|"Titulo" -> "8. Volta para o tempo", "Texto" -> "Tempo esgotado ao calcular as transformadas inversas.", "TeX" -> {}|>]]]];
  a["Passos"] = If[MissingQ[p], <|"Indisponivel" -> p[[1]]|>, p];
  ExportString[a, "JSON"]];

symsP[] := Values[$simbS];
fmtCoef[c_] := Module[{e = Expand[c]},
  If[FreeQ[e, _Real] && FreeQ[e, Root], Factor[e],
    Collect[e /. x_Real :> If[Abs[x] < 10^-12, 0, sig4[x]], symsP[]]]];
numQ[p_] := !gaussRacionalQ[p];
fracParcial[X_] := Module[{f = Together[X], num, den, q, r, lc, pol, termos = {}, imp = {}, tempo = 0, ok = True, pl, m, outros, g, c, pr},
  num = Numerator[f]; den = Denominator[f];
  If[!FreeQ[den, Alternatives @@ symsP[]] || !PolynomialQ[den, s], Return[$Failed]];
  If[Exponent[den, s] > 10, Return[$Failed]];
  {q, r} = PolynomialQuotientRemainder[num, den, s];
  If[q =!= 0, imp = Table[{Coefficient[q, s, k], k}, {k, 0, Exponent[q, s]}]];
  pol = polosDe[den];
  If[Total[pol[[All, 2]]] =!= Exponent[den, s], Return[$Failed]];
  lc = Coefficient[den, s, Exponent[den, s]];
  Do[{pl, m} = pp;
    g = r/(lc Times @@ ((s - #[[1]])^#[[2]] & /@ DeleteCases[pol, pp]));
    Do[c = 1/(m - j)! D[g, {s, m - j}] /. s -> pl;
       c = If[numQ[pl], Expand[N[c, 30]], Together[Expand[c]]];
       AppendTo[termos, {c, pl, j}], {j, 1, m}], {pp, pol}];
  Do[{c, pl, m} = tr;
    Which[
      Im[pl] == 0, tempo += Chop[c, 10^-20] t^(m - 1)/(m - 1)! Exp[Re[pl] t],
      TrueQ[N[Im[pl]] > 0], With[{re = Chop[ComplexExpand[Re[c]], 10^-20], im = Chop[ComplexExpand[Im[c]], 10^-20], sg = Re[pl], w = Im[pl]},
        tempo += 2 t^(m - 1)/(m - 1)! Exp[sg t] (re Cos[w t] - im Sin[w t])]], {tr, termos}];
  tempo = Expand[tempo] + Sum[ic[[1]] Derivative[ic[[2]]][DiracDelta][t], {ic, imp}] /. Derivative[0][DiracDelta] -> DiracDelta;
  {termos, imp, tempo}];
fmtTempo[x_] := Module[{e = Expand[x] /. x2_Real :> If[Abs[x2] < 10^-12, 0, sig4[x2]]},
  Collect[e, {E^_, Cos[_], Sin[_], DiracDelta[_], Derivative[_][DiracDelta][_]}, If[FreeQ[#, _Real], Factor[#], #] &]];
termoTeX[{c_, p_, j_}] := Module[{pp = If[numQ[p], arred[p], p], den},
  den = If[pp === 0, "s", "s" <> If[TrueQ[N[Re[pp]] > 0] || (Re[pp] == 0 && TrueQ[N[Im[pp]] > 0]), " - " <> texP[pp], " + " <> texP[-pp]]];
  "\\frac{" <> texP[fmtCoef[c]] <> "}{" <> den <> If[j > 1, "^{" <> ToString[j] <> "}", ""] <> "}"];
lerTempoV6[str_String] := Module[{sist, toks, partes, ex, priv, regras},
  sist = {"E", "t", "Cos", "Sin", "Sqrt", "DiracDelta", "Derivative", "Pi", "I", "Sinh", "Cosh", "HeavisideTheta"};
  If[IntersectingQ[Keys[$simbS], sist], Return[$Failed]];
  If[StringLength[str] > 20000, Return[$Failed]];
  toks = StringCases[str, RegularExpression["(\\d+\\.?\\d*(?:\\*\\^[+-]?\\d+)?|\\.\\d+(?:\\*\\^[+-]?\\d+)?)|([A-Za-z][A-Za-z0-9]*)|([-+*/()^\\[\\],])|(\\s+)|(.)"] :> {"$1", "$2", "$3", "$4", "$5"}];
  If[toks === {} || StringJoin[Flatten[toks]] =!= str || AnyTrue[toks, #[[5]] =!= "" &], Return[$Failed]];
  If[!AllTrue[DeleteCases[toks[[All, 2]], ""], MemberQ[Join[Keys[$simbS], sist], #] &], Return[$Failed]];
  (* cada nome vira um simbolo inerte num contexto proprio; so depois e trocado pelo simbolo permitido *)
  partes = Map[If[#[[2]] =!= "", "PassosLeituraSeg`z" <> #[[2]], #[[1]] <> #[[3]] <> #[[4]]] &, toks];
  ex = Block[{$Context = "PassosLeituraSeg`", $ContextPath = {"PassosLeituraSeg`"}}, Quiet[Check[ToExpression[StringJoin[partes], InputForm, Hold], $Failed]]];
  If[ex === $Failed, Return[$Failed]];
  priv[nm_] := Symbol["PassosLeituraSeg`z" <> StringReplace[nm, "_" -> "$u"]];
  regras = Join[
    (priv[#] -> $simbS[#]) & /@ Keys[$simbS],
    {priv["t"] -> t},
    (priv[#] -> Symbol["System`" <> #]) & /@ DeleteCases[sist, "t"]];
  ex = ex /. Dispatch[regras];
  ReleaseHold[ex]];
conferir[x_, ref_] := Module[{vals, pts, d},
  vals = Thread[symsP[] -> Table[RandomInteger[{1, 9}]/RandomInteger[{1, 5}], Length[symsP[]]]];
  pts = {0.37, 1.3, 2.9};
  d = Table[N[{(x /. vals /. DiracDelta[_] -> 0 /. Derivative[_][DiracDelta][_] -> 0) /. t -> tt, (ref /. vals /. DiracDelta[_] -> 0 /. Derivative[_][DiracDelta][_] -> 0) /. t -> tt}], {tt, pts}];
  If[!AllTrue[Flatten[d], NumericQ], Return[Missing[]]];
  AllTrue[d, Abs[#[[1]] - #[[2]]] <= 2*10^-3 Max[1, Abs[#[[2]]]] &]];
passo8[xs_, sol_, xLabel_, resultados_] := Module[{linhas = {}, notas = {}, conf = {}, fp, ref, rr, rot, ok, tx, impTeX},
  Do[With[{X = sol[[k]], x = xs[[k]]},
    rot = StringReplace[texP[x], {"E_{" -> "e_{", "I_{" -> "i_{"}];
    fp = fracParcial[X];
    If[fp === $Failed,
      AppendTo[notas, txtP[x] <> ": transformada inversa em forma fechada não disponível (denominador simbólico, ordem alta ou raízes sem forma fechada)."];
      AppendTo[conf, <|"Incognita" -> txtP[x], "ConfereComResultados" -> Null|>],
      impTeX = Map[texP[fmtCoef[#[[1]]]] <> If[#[[2]] == 0, "", ""] &, fp[[2]]];
      AppendTo[linhas, texP[x] <> "(s) = " <> StringReplace[StringRiffle[Join[
           MapIndexed[If[#1[[2]] == 0, texP[fmtCoef[#1[[1]]]], texP[fmtCoef[#1[[1]]]] <> " s^{" <> ToString[#1[[2]]] <> "}"] &, Select[fp[[2]], #[[1]] =!= 0 &]],
           termoTeX /@ Select[fp[[1]], #[[1]] =!= 0 &]], " + "], "+ -" -> "- "]];
      AppendTo[linhas, rot <> "(t) = " <> texP[fmtTempo[fp[[3]]]] <> ",\\quad t \\ge 0"];
      rr = SelectFirst[resultados, Lookup[#, "Local", ""] === xLabel[x][[1]] &, None];
      ref = If[AssociationQ[rr] && AssociationQ[Lookup[rr, "Tempo", None]] && StringQ[rr["Tempo"]["Expressao"]], lerTempoV6[rr["Tempo"]["Expressao"]], $Failed];
      ok = If[ref === $Failed, Null, TrueQ[conferir[fp[[3]], ref]] || TrueQ[conferir[fmtTempo[fp[[3]]], ref]]];
      AppendTo[conf, <|"Incognita" -> txtP[x], "Local" -> xLabel[x][[1]], "Tempo" -> txtP[fmtTempo[fp[[3]]]], "ConfereComResultados" -> If[MissingQ[ok], Null, ok]|>]]], {k, Length[xs]}];
  <|"Titulo" -> "8. Volta para o tempo",
    "Texto" -> StringRiffle[Join[{"Para cada incógnita: frações parciais de X(s) (resíduos em cada polo; polos repetidos geram termos t^k e^{pt}/k!, pares complexos viram e^{σt}(cos ωt, sen ωt) e uma parte imprópria (quociente polinomial) vira impulsos δ(t)), depois a transformada inversa para t ≥ 0. Coeficientes com 4 algarismos quando os polos não são racionais."}, notas,
       {"Conferência com as respostas no tempo de Resultados: " <> StringRiffle[(#["Incognita"] <> " " <> Switch[#["ConfereComResultados"], True, "confere", False, "NÃO confere", _, "sem comparação"]) & /@ conf, "; "] <> "."}], "\n"],
    "TeX" -> linhas, "Conferencia" -> conf|>];

(* ===== v8: limites do pedido e camada externa ===== *)

$segMaxPedido = 20000;
$segMaxComponentes = 40;
$segMaxNos = 40;
$segMaxNumeroNo = 1000;
$segMaxCampo = 200;
$segTempoTotal = 20;
$segPrazoPassos = 17;
$segMemoria = 6*10^8;

$segTipos = {"Resistor", "Capacitor", "Inductor", "VoltageSource", "CurrentSource", "VCVS", "VCCS", "CCVS", "CCCS", "Transformer"};
$segCamposValor = {"Valor", "Modulo", "Fase", "Razao", "v0", "V0", "i0", "I0", "CondicaoInicial"};

erroJSON[msg_String] := ExportString[<|"Erro" -> msg|>, "JSON"];

segNomeValidoQ[nm_] := StringQ[nm] && 1 <= StringLength[nm] <= $segMaxNome && StringMatchQ[nm, RegularExpression["[\\p{L}\\p{N}_.\\- ]+"]];

segCampoValidoQ[v_] := Which[
  StringQ[v], StringLength[v] <= $segMaxCampo,
  IntegerQ[v] || Head[v] === Real, Abs[v] <= 10^30,
  v === Null, True,
  True, False];

(* Devolve Null se a estrutura passa; senao, a mensagem de erro. Pedidos com JSON quebrado ou sem Config/Netlist
   seguem para processCircuitBase, que ja tem mensagens proprias para esses casos. *)
validarEstrutura[payloadStr_String] := Catch[Module[{payload, config, comps, nome, tipo, nos, lap, todosNos, rotulo},
  payload = Quiet[Check[ImportString[payloadStr, "RawJSON"], $Failed]];
  If[!AssociationQ[payload] || !KeyExistsQ[payload, "Config"] || !KeyExistsQ[payload, "Netlist"], Throw[Null]];
  config = payload["Config"];
  comps = payload["Netlist"];
  If[!AssociationQ[config], Throw["Formato de payload inválido: Config precisa ser um objeto."]];
  If[KeyExistsQ[config, "Modo"] && !(StringQ[config["Modo"]] && StringLength[config["Modo"]] <= 20), Throw["O campo Modo da configuração é inválido."]];
  If[KeyExistsQ[config, "Frequencia"] && !segCampoValidoQ[config["Frequencia"]], Throw["O campo Frequencia da configuração é inválido."]];
  If[!ListQ[comps], Throw[Null]];
  If[Length[comps] > $segMaxComponentes, Throw["O circuito tem " <> ToString[Length[comps]] <> " componentes. O limite é " <> ToString[$segMaxComponentes] <> "."]];
  todosNos = {};
  Do[
    If[!AssociationQ[c], Throw["Há um item do Netlist que não é um componente válido."]];
    nome = Lookup[c, "Componente", Missing[]];
    If[!MissingQ[nome] && !segNomeValidoQ[nome],
      Throw["Nome de componente inválido. Use até " <> ToString[$segMaxNome] <> " caracteres entre letras, números, espaço, _ . e -."]];
    rotulo = If[StringQ[nome], nome, "sem nome"];
    tipo = Lookup[c, "Tipo", Missing[]];
    If[!MemberQ[$segTipos, tipo], Throw["O componente " <> rotulo <> " tem um tipo desconhecido."]];
    nos = Lookup[c, "Nos", Missing[]];
    If[!ListQ[nos] || !(2 <= Length[nos] <= 4) || !AllTrue[nos, # === Null || (IntegerQ[#] && 0 <= # <= $segMaxNumeroNo) &],
      Throw["Os nós do componente " <> rotulo <> " precisam ser números inteiros de 0 a " <> ToString[$segMaxNumeroNo] <> "."]];
    todosNos = Join[todosNos, Cases[nos, _Integer]];
    Do[If[KeyExistsQ[c, k] && !segCampoValidoQ[c[k]],
        Throw["O campo " <> k <> " do componente " <> rotulo <> " é longo demais ou tem formato inválido."]], {k, $segCamposValor}];
    If[KeyExistsQ[c, "Alvo"] && !(c["Alvo"] === Null || segNomeValidoQ[c["Alvo"]] || c["Alvo"] === ""),
      Throw["O campo Alvo do componente " <> rotulo <> " é inválido."]];
    lap = Lookup[c, "Laplace", Null];
    If[AssociationQ[lap],
      Do[If[KeyExistsQ[lap, k] && !segCampoValidoQ[lap[k]],
          Throw["O campo " <> k <> " da fonte " <> rotulo <> " é longo demais ou tem formato inválido."]], {k, {"Tipo", "Amplitude", "Alpha"}}]],
    {c, comps}];
  If[Length[DeleteCases[DeleteDuplicates[todosNos], 0]] > $segMaxNos, Throw["O circuito tem nós demais. O limite é " <> ToString[$segMaxNos] <> "."]];
  Null]];

processCircuitSeguro[payload_] := Module[{erro, res},
  res = Which[
    !StringQ[payload], erroJSON["Pedido inválido."],
    StringLength[payload] > $segMaxPedido, erroJSON["O pedido é grande demais. O limite é de " <> ToString[$segMaxPedido] <> " caracteres."],
    True,
      erro = Quiet[validarEstrutura[payload]];
      If[StringQ[erro], erroJSON[erro],
        Quiet[TimeConstrained[MemoryConstrained[processCircuit[payload], $segMemoria, $segSemMemoria], $segTempoTotal, $segSemTempo]]]];
  Which[
    res === $segSemTempo, erroJSON["O cálculo passou do limite de tempo (" <> ToString[$segTempoTotal] <> " s). Simplifique o circuito."],
    res === $segSemMemoria, erroJSON["O cálculo passou do limite de memória. Simplifique o circuito."],
    StringQ[res] && StringLength[res] > 0, res,
    True, erroJSON["Falha interna ao montar a resposta. Verifique o circuito."]]];
