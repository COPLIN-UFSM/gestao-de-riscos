from collections import defaultdict
from datetime import date
from uuid import UUID

from django.db import transaction
from django.db.models import Exists, OuterRef, Q, Subquery
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from .exporters import (
    exportar_relatorio_gerencial,
    exportar_risco_excel,
    exportar_risco_pdf,
    exportar_riscos_excel,
)
from .models import (
    ComentarioMonitoramento,
    ComentarioPlano,
    DesafioPDI,
    HistoricoPlano,
    Macroprocesso,
    Monitoramento,
    ObjetivoPDI,
    PlanoAcao,
    Processo,
    Risco,
    RiscoFavorito,
    NotificacaoMencao,
)
from .serializers import (
    ComentarioMonitoramentoSerializer,
    ComentarioPlanoSerializer,
    DesafioPDISerializer,
    HistoricoPlanoSerializer,
    MacroprocessoSerializer,
    MonitoramentoSerializer,
    ObjetivoPDISerializer,
    PlanoAcaoSerializer,
    ProcessoSerializer,
    RiscoSerializer,
)


class PertenceAoSetorDoRisco(permissions.BasePermission):
    """
    Permissão que permite visualizar a qualquer gestor, mas
    restringe a edição apenas a gestores vinculados ao setor do risco.
    """
    def has_object_permission(self, request, view, obj):
        # Métodos de leitura (GET, HEAD, OPTIONS) são permitidos para qualquer gestor logado
        if request.method in permissions.SAFE_METHODS:
            return True
        
        # Para edição, verifica se o setor do risco está entre os setores do usuário
        # obj pode ser um Risco ou ter uma relação direta com Risco
        if isinstance(obj, Risco):
            setor_do_risco = obj.setor
        elif hasattr(obj, 'risco'):
            setor_do_risco = obj.risco.setor
        else:
            return False

        return request.user.setores.filter(id=setor_do_risco.id).exists()

class RiscoViewSet(viewsets.ModelViewSet):
    queryset = Risco.objects.all()
    serializer_class = RiscoSerializer
    permission_classes = [permissions.IsAuthenticated, PertenceAoSetorDoRisco]
    lookup_field = 'uuid'

    # Ordem canônica das categorias — fonte de verdade do backend.
    # O frontend espelha esta lista em src/frontend/src/utils/categorias.js.
    # Mantenha os dois sincronizados ao alterar categorias.
    CATEGORY_ORDER = ["Operacional", "Estratégico", "Integridade", "Imagem", "Financeiro"]

    def _base_manager(self):
        """Retorna all_objects para superusuários com ?incluir_inativos=true."""
        if (
            self.request.user.is_superuser
            and self.request.query_params.get('incluir_inativos') == 'true'
        ):
            return Risco.all_objects
        return Risco.objects

    def get_queryset(self):
        queryset = self._base_manager().select_related(
            "setor",
            "objetivo__desafio",
            "macroprocesso",
            "processo",
        ).prefetch_related("planos_acao", "monitoramentos").annotate(
            _favorito_usuario=Exists(
                RiscoFavorito.objects.filter(
                    risco_id=OuterRef("pk"),
                    usuario=self.request.user,
                )
            )
        )

        setor_id = self.request.query_params.get('setor')
        categoria = self.request.query_params.get('categoria')
        search = self.request.query_params.get('search')
        data_inicio = self.request.query_params.get('data_inicio')
        data_fim = self.request.query_params.get('data_fim')
        ordenacao = self.request.query_params.get('ordenacao', 'desc')
        favoritos_no_topo = self.request.user.preferencias.get('favoritos_no_topo', True)

        if setor_id:
            queryset = queryset.filter(setor_id=setor_id)

        apenas_favoritos = self.request.query_params.get('favoritos') == 'true'
        if apenas_favoritos:
            queryset = queryset.filter(_favorito_usuario=True)

        if categoria:
            queryset = queryset.filter(categoria=categoria)

        if search:
            queryset = queryset.filter(
                Q(evento__icontains=search) |
                Q(causa__icontains=search) |
                Q(consequencia__icontains=search) |
                Q(macroprocesso__nome__icontains=search) |
                Q(processo__nome__icontains=search) |
                Q(objetivo__descricao__icontains=search) |
                Q(objetivo__codigo__icontains=search) |
                Q(
                    pk__in=PlanoAcao.all_objects.filter(
                        responsavel__icontains=search
                    ).values("risco_id")
                )
            )

        if data_inicio:
            planos_inicio = PlanoAcao.all_objects.filter(
                risco_id=OuterRef("pk"),
                data_inicio__gte=data_inicio
            )
            queryset = queryset.filter(Exists(planos_inicio))

        if data_fim:
            planos_fim = PlanoAcao.all_objects.filter(
                risco_id=OuterRef("pk"),
                data_fim__lte=data_fim
            )
            queryset = queryset.filter(Exists(planos_fim))

        ordenacao_map = {
            'asc': 'id',
            'desc': '-id',
            'nivel_desc': '-nivel_residual',
            'nivel_asc': 'nivel_residual',
        }

        if ordenacao == 'prazo_asc':
            prazo = PlanoAcao.all_objects.filter(
                risco_id=OuterRef("pk")
            ).order_by("data_fim").values("data_fim")[:1]

            queryset = queryset.annotate(
                _prazo_ordenacao=Subquery(prazo)
            )
            ordenacao_campos = ["_prazo_ordenacao"]
            if favoritos_no_topo:
                ordenacao_campos.insert(0, "-_favorito_usuario")
            queryset = queryset.order_by(*ordenacao_campos)

        elif ordenacao == 'prazo_desc':
            prazo = PlanoAcao.all_objects.filter(
                risco_id=OuterRef("pk")
            ).order_by("-data_fim").values("data_fim")[:1]

            queryset = queryset.annotate(
                _prazo_ordenacao=Subquery(prazo)
            )
            ordenacao_campos = ["-_prazo_ordenacao"]
            if favoritos_no_topo:
                ordenacao_campos.insert(0, "-_favorito_usuario")
            queryset = queryset.order_by(*ordenacao_campos)

        else:
            ordenacao_campos = [ordenacao_map.get(ordenacao, '-id')]
            if favoritos_no_topo:
                ordenacao_campos.insert(0, "-_favorito_usuario")
            queryset = queryset.order_by(*ordenacao_campos)

        return queryset

    @action(detail=True, methods=['post', 'delete'], permission_classes=[permissions.IsAuthenticated])
    def favorito(self, request, uuid=None):
        risco = self.get_object()
        if request.method == 'POST':
            RiscoFavorito.objects.get_or_create(usuario=request.user, risco=risco)
            favorito = True
        else:
            RiscoFavorito.objects.filter(usuario=request.user, risco=risco).delete()
            favorito = False
        return Response({"favorito": favorito})

    @action(detail=False, methods=['get', 'put'], url_path='favoritos')
    def favoritos(self, request):
        if request.method == 'GET':
            riscos = Risco.objects.filter(
                favoritado_por__usuario=request.user
            ).select_related('setor').order_by('evento')
            return Response([
                {
                    "uuid": str(risco.uuid),
                    "evento": risco.evento,
                    "categoria": risco.categoria,
                    "setor": risco.setor.label_curto,
                }
                for risco in riscos
            ])

        uuids = request.data.get('riscos')
        if not isinstance(uuids, list) or any(not isinstance(uuid, str) for uuid in uuids):
            return Response(
                {"erro": "Envie uma lista de UUIDs de riscos."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            uuid_values = [UUID(value) for value in uuids]
        except ValueError:
            return Response(
                {"erro": "Um ou mais UUIDs informados são inválidos."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if len(uuid_values) != len(set(uuid_values)):
            return Response(
                {"erro": "A lista contém riscos duplicados."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        riscos = list(Risco.objects.filter(uuid__in=uuid_values))
        if len(riscos) != len(uuid_values):
            return Response(
                {"erro": "Um ou mais riscos informados não existem."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            RiscoFavorito.objects.filter(usuario=request.user).delete()
            RiscoFavorito.objects.bulk_create([
                RiscoFavorito(usuario=request.user, risco=risco)
                for risco in riscos
            ])

        return Response({"mensagem": "Favoritos atualizados."})

    def _normalize_status(self, status_label):
        normalized = (status_label or "").lower()
        if "conclu" in normalized:
            return "concluidas"
        if "andamento" in normalized:
            return "em_andamento"
        if "atras" in normalized:
            return "atrasadas"
        if "nao" in normalized or "não" in normalized:
            return "nao_iniciadas"
        return "outros"

    def _serialize_planos(self, planos, primeira_acao_por_risco, monitoramentos_por_risco):
        planos_data = RiscoSerializer(planos, many=True).data
        for plano, plano_data in zip(planos, planos_data):
            acao = primeira_acao_por_risco.get(plano.id)
            monitoramento = monitoramentos_por_risco.get(plano.id)
            plano_data["periodo_acao"] = {
                "data_inicio": acao.data_inicio.isoformat() if acao else None,
                "data_fim": acao.data_fim.isoformat() if acao else None,
            }
            plano_data["possui_monitoramento"] = monitoramento is not None
        return planos_data

    def _build_analytics(self, queryset):
        planos = list(queryset)
        planos_ids = [plano.id for plano in planos]

        acoes = list(
            PlanoAcao.objects.filter(risco_id__in=planos_ids)
            .select_related("risco")
            .order_by("risco_id", "data_inicio", "id")
        )
        monitoramentos = list(
            Monitoramento.objects.filter(risco_id__in=planos_ids)
            .select_related("risco")
            .order_by("risco_id", "-data_verificacao", "-id")
        )

        primeira_acao_por_risco = {}
        monitoramentos_por_risco = {}
        for acao in acoes:
            primeira_acao_por_risco.setdefault(acao.risco_id, acao)
        for monitoramento in monitoramentos:
            monitoramentos_por_risco.setdefault(monitoramento.risco_id, monitoramento)

        categorias = {categoria: 0 for categoria in self.CATEGORY_ORDER}
        riscos_por_nivel = {
            "extremo": 0,
            "alto": 0,
            "moderado": 0,
            "baixo": 0,
        }
        matriz_residual = defaultdict(int)
        ranking_unidades = {}
        planos_melhorados = 0

        for plano in planos:
            categorias.setdefault(plano.categoria, 0)
            categorias[plano.categoria] += 1

            if plano.nivel_residual >= 20:
                riscos_por_nivel["extremo"] += 1
            elif plano.nivel_residual >= 12:
                riscos_por_nivel["alto"] += 1
            elif plano.nivel_residual >= 4:
                riscos_por_nivel["moderado"] += 1
            else:
                riscos_por_nivel["baixo"] += 1

            if plano.nivel_residual < plano.nivel_risco:
                planos_melhorados += 1

            matriz_residual[(plano.prob_residual, plano.imp_residual)] += 1

            unidade_nome = getattr(plano.setor, "label_curto", None) or plano.setor.nome
            ranking = ranking_unidades.setdefault(
                plano.setor_id,
                {
                    "id": plano.setor_id,
                    "nome": unidade_nome,
                    "pontos": 0,
                    "quantidade_riscos": 0,
                    "criticos": 0,
                },
            )
            ranking["pontos"] += int(plano.nivel_residual or 0)
            ranking["quantidade_riscos"] += 1
            if plano.nivel_residual >= 12:
                ranking["criticos"] += 1

        status_tratamentos = {
            "em_andamento": 0,
            "concluidas": 0,
            "atrasadas": 0,
            "nao_iniciadas": 0,
        }
        today = date.today()
        acoes_atrasadas = 0
        for acao in acoes:
            status_chave = self._normalize_status(acao.status)
            if status_chave in status_tratamentos:
                status_tratamentos[status_chave] += 1
            if status_chave != "concluidas" and acao.data_fim < today:
                acoes_atrasadas += 1

        unidades_maior_exposicao = sorted(
            ranking_unidades.values(),
            key=lambda item: (-item["pontos"], -item["quantidade_riscos"], item["nome"]),
        )[:5]

        total_planos = len(planos)
        riscos_monitorados = len(monitoramentos_por_risco)
        cobertura_monitoramento = round((riscos_monitorados / total_planos) * 100, 1) if total_planos else 0
        taxa_mitigacao = round((planos_melhorados / total_planos) * 100, 1) if total_planos else 0

        planos_ordenados = sorted(
            planos,
            key=lambda plano: (-plano.nivel_residual, -plano.nivel_risco, plano.id),
        )
        riscos_prioritarios = []
        for plano in planos_ordenados[:5]:
            acao = primeira_acao_por_risco.get(plano.id)
            monitoramento = monitoramentos_por_risco.get(plano.id)
            plano_data = RiscoSerializer(plano).data
            plano_data["responsavel"] = acao.responsavel if acao else None
            plano_data["tipo_resposta"] = acao.tipo_resposta if acao else None
            plano_data["status_tratamento"] = acao.status if acao else None
            plano_data["possui_monitoramento"] = monitoramento is not None
            riscos_prioritarios.append(plano_data)

        return {
            "planos": self._serialize_planos(planos, primeira_acao_por_risco, monitoramentos_por_risco),
            "total_planos": total_planos,
            "riscos_criticos": riscos_por_nivel["alto"] + riscos_por_nivel["extremo"],
            "riscos_por_nivel": riscos_por_nivel,
            "tratamentos_ativos": status_tratamentos["em_andamento"],
            "tratamentos_concluidos": status_tratamentos["concluidas"],
            "tratamentos_atrasados": status_tratamentos["atrasadas"],
            "tratamentos_nao_iniciados": status_tratamentos["nao_iniciadas"],
            "acoes_atrasadas": acoes_atrasadas,
            "setores_filtrados": len({plano.setor_id for plano in planos}),
            "riscos_sem_acao": max(total_planos - len(primeira_acao_por_risco), 0),
            "riscos_monitorados": riscos_monitorados,
            "cobertura_monitoramento": cobertura_monitoramento,
            "objetivos_cobertos": len({plano.objetivo_id for plano in planos}),
            "desafios_cobertos": len({plano.objetivo.desafio_id for plano in planos}),
            "taxa_mitigacao": taxa_mitigacao,
            "riscos_melhorados": planos_melhorados,
            "status_tratamentos": status_tratamentos,
            "distribuicao_categorias": [
                {"nome": categoria, "quantidade": categorias.get(categoria, 0)}
                for categoria in self.CATEGORY_ORDER
            ],
            "unidades_maior_exposicao": unidades_maior_exposicao,
            "matriz_residual": [
                {
                    "probabilidade": probabilidade,
                    "impacto": impacto,
                    "quantidade": matriz_residual.get((probabilidade, impacto), 0),
                    "score": probabilidade * impacto,
                }
                for impacto in [5, 4, 3, 2, 1]
                for probabilidade in [1, 2, 3, 4, 5]
            ],
            "riscos_prioritarios": riscos_prioritarios,
        }

    @action(detail=False, methods=['get'])
    def estatisticas(self, request):
        """Retorna estatísticas globais para os cards do dashboard."""
        total = Risco.objects.count()
        riscos_altos = Risco.objects.filter(nivel_residual__gte=12).count()
        
        # Estatísticas baseadas nos Planos de Ação
        concluidos = PlanoAcao.objects.filter(status='Concluída').count()
        em_revisao = PlanoAcao.objects.filter(status='Em andamento').count()
        
        return Response({
            "total_planos": total,
            "riscos_altos": riscos_altos,
            "em_revisao": em_revisao,
            "concluidos": concluidos
        })

    @action(detail=False, methods=['get'])
    def dashboard(self, request):
        """Retorna os dados consolidados da dashboard respeitando filtros."""
        return Response(self._build_analytics(self.get_queryset()))

    @action(detail=False, methods=['get'], url_path='mapa-analytics')
    def mapa_analytics(self, request):
        """Retorna os dados analíticos do mapa de riscos respeitando filtros."""
        analytics = self._build_analytics(self.get_queryset())
        return Response({
            "total_riscos": analytics["total_planos"],
            "distribuicao_categorias": analytics["distribuicao_categorias"],
            "unidades_maior_pontuacao": analytics["unidades_maior_exposicao"],
            "taxa_mitigacao": analytics["taxa_mitigacao"],
            "riscos_melhorados": analytics["riscos_melhorados"],
            "riscos_sem_acao": analytics["riscos_sem_acao"],
            "riscos_monitorados": analytics["riscos_monitorados"],
            "cobertura_monitoramento": analytics["cobertura_monitoramento"],
            "objetivos_cobertos": analytics["objetivos_cobertos"],
            "desafios_cobertos": analytics["desafios_cobertos"],
            "acoes_atrasadas": analytics["acoes_atrasadas"],
            "resumo_niveis": analytics["riscos_por_nivel"],
            "matriz_residual": analytics["matriz_residual"],
            "riscos_prioritarios": analytics["riscos_prioritarios"],
            "status_tratamentos": analytics["status_tratamentos"],
        })

    def create(self, request, *args, **kwargs):
        id_setor = request.data.get('setor')
        if not request.user.setores.filter(id=id_setor).exists():
            return Response(
                {"erro": "Você só pode criar riscos para setores aos quais está vinculado."},
                status=status.HTTP_403_FORBIDDEN
            )
        return super().create(request, *args, **kwargs)

    def perform_update(self, serializer):
        super().perform_update(serializer)
        risco = serializer.instance
        HistoricoPlano.objects.create(
            risco=risco,
            usuario_nome=self.request.user.nome,
            descricao="Plano atualizado",
        )

    @extend_schema(operation_id='riscos_exportar_excel_lista')
    @action(detail=False, methods=['get'], url_path='exportar-excel')
    def exportar_excel(self, request):
        return exportar_riscos_excel(self.get_queryset())

    @action(detail=False, methods=['get'], url_path='exportar-relatorio')
    def exportar_relatorio_gerencial(self, request):
        return exportar_relatorio_gerencial(self.get_queryset())

    @action(detail=True, methods=['post'], url_path='duplicar')
    def duplicar(self, request, uuid=None):
        original = self.get_object()
        novo = Risco.objects.create(
            setor=original.setor,
            objetivo=original.objetivo,
            macroprocesso=original.macroprocesso,
            categoria=original.categoria,
            evento=original.evento,
            causa=original.causa,
            consequencia=original.consequencia,
            controles_atuais=original.controles_atuais,
            eficacia_controle=original.eficacia_controle,
            probabilidade=original.probabilidade,
            impacto=original.impacto,
            prob_residual=original.prob_residual,
            imp_residual=original.imp_residual,
        )
        HistoricoPlano.objects.create(
            risco=novo,
            usuario_nome=request.user.nome,
            descricao=f"Plano criado como cópia de “{original.evento[:220]}”",
        )
        serializer = self.get_serializer(novo)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @extend_schema(operation_id='riscos_exportar_excel_individual')
    @action(detail=True, methods=['get'], url_path='exportar-excel')
    def exportar_excel_individual(self, request, uuid=None):
        return exportar_risco_excel(self.get_object())

    @action(detail=True, methods=['get'], url_path='exportar-pdf')
    def exportar_pdf(self, request, uuid=None):
        return exportar_risco_pdf(self.get_object())

    @action(detail=True, methods=['get'], url_path='historico')
    def historico(self, request, uuid=None):
        risco = self.get_object()
        entradas = risco.historico.all()
        serializer = HistoricoPlanoSerializer(entradas, many=True)
        return Response(serializer.data)

class DesafioPDIViewSet(viewsets.ModelViewSet):
    queryset = DesafioPDI.objects.all()
    serializer_class = DesafioPDISerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = None

class MacroprocessoViewSet(viewsets.ModelViewSet):
    queryset = Macroprocesso.objects.all()
    serializer_class = MacroprocessoSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = None


class ProcessoViewSet(viewsets.ModelViewSet):
    queryset = Processo.objects.select_related("macroprocesso").prefetch_related("unidades")
    serializer_class = ProcessoSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        queryset = super().get_queryset()
        unidade_id = self.request.query_params.get("unidade")
        busca = self.request.query_params.get("search")
        if unidade_id:
            queryset = queryset.filter(unidades__id=unidade_id)
        if busca:
            queryset = queryset.filter(nome__icontains=busca)
        return queryset.distinct().order_by("nome")

    @action(detail=True, methods=["post"], url_path="unir")
    @transaction.atomic
    def unir(self, request, pk=None):
        origem = self.get_object()
        destino_id = request.data.get("destino_id")
        if not destino_id:
            return Response(
                {"erro": "Selecione o processo de destino."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            destino = Processo.objects.select_for_update().get(pk=destino_id)
        except (Processo.DoesNotExist, TypeError, ValueError):
            return Response(
                {"erro": "O processo de destino não foi encontrado."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if origem.pk == destino.pk:
            return Response(
                {"erro": "Selecione um processo diferente para receber os riscos."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        riscos_origem = Risco.all_objects.filter(processo=origem)
        setores_afetados = set(origem.unidades.values_list("id", flat=True))
        setores_afetados.update(destino.unidades.values_list("id", flat=True))
        setores_afetados.update(
            riscos_origem.values_list("setor_id", flat=True).distinct()
        )
        if not request.user.is_superuser and not set(
            request.user.setores.values_list("id", flat=True)
        ).issuperset(setores_afetados):
            return Response(
                {"erro": "Você precisa estar vinculado a todas as unidades afetadas para unir estes processos."},
                status=status.HTTP_403_FORBIDDEN,
            )

        unidades_origem = list(origem.unidades.all())
        if unidades_origem:
            destino.unidades.add(*unidades_origem)

        riscos_para_migrar = list(riscos_origem.select_related("setor"))
        riscos_migrados = len(riscos_para_migrar)
        for risco in riscos_para_migrar:
            HistoricoPlano.objects.create(
                risco=risco,
                usuario=request.user,
                usuario_nome=request.user.nome,
                descricao=f"Processo migrado de “{origem.nome}” para “{destino.nome}”.",
            )
        riscos_origem.update(
            processo=destino,
            macroprocesso=destino.macroprocesso,
        )

        origem.delete()
        return Response({
            "riscos_migrados": riscos_migrados,
            "processo_destino": ProcessoSerializer(destino).data,
        })


class ObjetivoPDIViewSet(viewsets.ModelViewSet):
    queryset = ObjetivoPDI.objects.all()
    serializer_class = ObjetivoPDISerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = None

class PlanoAcaoViewSet(viewsets.ModelViewSet):
    queryset = PlanoAcao.objects.all()
    serializer_class = PlanoAcaoSerializer
    permission_classes = [permissions.IsAuthenticated, PertenceAoSetorDoRisco]

    def get_queryset(self):
        manager = (
            PlanoAcao.all_objects
            if self.request.user.is_superuser
            and self.request.query_params.get('incluir_inativos') == 'true'
            else PlanoAcao.objects
        )
        queryset = manager.select_related("risco", "risco__setor").all()
        risco_uuid = self.request.query_params.get("risco")
        if risco_uuid:
            queryset = queryset.filter(risco__uuid=risco_uuid)
        return queryset.order_by("id")

    def perform_update(self, serializer):
        if serializer.validated_data.get('status') == 'Concluída':
            serializer.validated_data['progresso'] = 100
        serializer.save(atualizado_por=self.request.user, atualizado_em=timezone.now())
        plano = serializer.instance
        HistoricoPlano.objects.create(
            risco=plano.risco,
            usuario=self.request.user,
            plano_acao=plano,
            usuario_nome=self.request.user.nome,
            descricao="Plano de ação atualizado",
        )

    def perform_create(self, serializer):
        serializer.save(criado_por=self.request.user)
        plano = serializer.instance
        HistoricoPlano.objects.create(
            risco=plano.risco,
            usuario=self.request.user,
            plano_acao=plano,
            usuario_nome=self.request.user.nome,
            descricao="Plano de ação cadastrado.",
        )


class MonitoramentoViewSet(viewsets.ModelViewSet):
    queryset = Monitoramento.objects.all()
    serializer_class = MonitoramentoSerializer
    permission_classes = [permissions.IsAuthenticated, PertenceAoSetorDoRisco]

    def get_queryset(self):
        queryset = Monitoramento.objects.select_related("risco", "risco__setor").all()
        risco_uuid = self.request.query_params.get("risco")
        if risco_uuid:
            queryset = queryset.filter(risco__uuid=risco_uuid)
        return queryset.order_by("-data_verificacao")

    def perform_create(self, serializer):
        serializer.save(criado_por=self.request.user)
        monitoramento = serializer.instance
        HistoricoPlano.objects.create(
            risco=monitoramento.risco,
            usuario=self.request.user,
            monitoramento=monitoramento,
            usuario_nome=self.request.user.nome,
            descricao="Monitoramento registrado.",
        )

    def perform_update(self, serializer):
        serializer.save(atualizado_por=self.request.user, atualizado_em=timezone.now())
        monitoramento = serializer.instance
        HistoricoPlano.objects.create(
            risco=monitoramento.risco,
            usuario=self.request.user,
            monitoramento=monitoramento,
            usuario_nome=self.request.user.nome,
            descricao="Monitoramento atualizado.",
        )


class PodeGerenciarProprioComentario(permissions.BasePermission):
    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS:
            return True
        return obj.usuario_id == request.user.id


def usuario_pode_comentar_no_risco(user, risco):
    if user.is_superuser:
        return True
    return user.setores.filter(id=risco.setor_id).exists()


def criar_notificacoes_mencoes(comentario, mencionados, autor, plano, tipo):
    setor_id = plano.setor_id
    usuarios = {
        usuario.id: usuario
        for usuario in mencionados
        if usuario.id != autor.id
        and usuario.setores.filter(id=setor_id).exists()
    }
    for usuario in usuarios.values():
        dados = {
            "usuario": usuario,
            "mencionado_por": autor,
            "plano": plano,
        }
        if tipo == "plano":
            dados["comentario_plano"] = comentario
        else:
            dados["comentario_monitoramento"] = comentario
        NotificacaoMencao.objects.get_or_create(
            usuario=usuario,
            **(
                {"comentario_plano": comentario}
                if tipo == "plano"
                else {"comentario_monitoramento": comentario}
            ),
            defaults=dados,
        )


def reconciliar_notificacoes_mencoes(comentario, mencionados, autor, plano, tipo):
    setor_id = plano.setor_id
    usuarios_validos = {
        usuario.id: usuario
        for usuario in mencionados
        if usuario.id != autor.id
        and usuario.setores.filter(id=setor_id).exists()
    }
    if tipo == "plano":
        notificacoes = NotificacaoMencao.objects.filter(comentario_plano=comentario)
    else:
        notificacoes = NotificacaoMencao.objects.filter(comentario_monitoramento=comentario)
    if usuarios_validos:
        notificacoes.exclude(usuario_id__in=usuarios_validos.keys()).delete()
    else:
        notificacoes.delete()
    criar_notificacoes_mencoes(
        comentario=comentario,
        mencionados=list(usuarios_validos.values()),
        autor=autor,
        plano=plano,
        tipo=tipo,
    )


class ComentarioPlanoViewSet(viewsets.ModelViewSet):
    queryset = ComentarioPlano.objects.select_related(
        "plano", "plano__setor", "usuario", "editado_por"
    )
    serializer_class = ComentarioPlanoSerializer
    permission_classes = [permissions.IsAuthenticated, PodeGerenciarProprioComentario]
    pagination_class = None

    def get_queryset(self):
        queryset = super().get_queryset()
        if not self.request.user.is_superuser:
            queryset = queryset.filter(plano__setor__in=self.request.user.setores.all())
        plano_uuid = self.request.query_params.get("plano")
        if plano_uuid:
            queryset = queryset.filter(plano__uuid=plano_uuid)
        return queryset.order_by("data_hora", "id")

    def perform_create(self, serializer):
        mencionados = serializer.validated_data.pop("mencionados", [])
        plano = serializer.validated_data["plano"]
        if not usuario_pode_comentar_no_risco(self.request.user, plano):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Você não pertence ao setor deste plano de risco.")
        comentario = serializer.save(usuario=self.request.user)
        reconciliar_notificacoes_mencoes(
            comentario=comentario,
            mencionados=mencionados,
            autor=self.request.user,
            plano=plano,
            tipo="plano",
        )

    def perform_update(self, serializer):
        comentario = serializer.instance
        if comentario.usuario_id != self.request.user.id:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Somente o autor pode editar este comentário.")
        mencionados = serializer.validated_data.pop("mencionados", [])
        comentario = serializer.save(
            editado_por=self.request.user,
            editado_em=timezone.now(),
        )
        reconciliar_notificacoes_mencoes(
            comentario=comentario,
            mencionados=mencionados,
            autor=self.request.user,
            plano=comentario.plano,
            tipo="plano",
        )


class ComentarioMonitoramentoViewSet(viewsets.ModelViewSet):
    queryset = ComentarioMonitoramento.objects.select_related(
        "monitoramento", "monitoramento__risco", "monitoramento__risco__setor",
        "usuario", "editado_por",
    )
    serializer_class = ComentarioMonitoramentoSerializer
    permission_classes = [permissions.IsAuthenticated, PodeGerenciarProprioComentario]
    pagination_class = None

    def get_queryset(self):
        queryset = super().get_queryset()
        if not self.request.user.is_superuser:
            queryset = queryset.filter(
                monitoramento__risco__setor__in=self.request.user.setores.all()
            )
        monitoramento_id = self.request.query_params.get("monitoramento")
        if monitoramento_id:
            queryset = queryset.filter(monitoramento_id=monitoramento_id)
        return queryset.order_by("data_hora", "id")

    def perform_create(self, serializer):
        mencionados = serializer.validated_data.pop("mencionados", [])
        monitoramento = serializer.validated_data["monitoramento"]
        if not usuario_pode_comentar_no_risco(self.request.user, monitoramento.risco):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Você não pertence ao setor deste monitoramento.")
        comentario = serializer.save(usuario=self.request.user)
        reconciliar_notificacoes_mencoes(
            comentario=comentario,
            mencionados=mencionados,
            autor=self.request.user,
            plano=monitoramento.risco,
            tipo="monitoramento",
        )

    def perform_update(self, serializer):
        comentario = serializer.instance
        if comentario.usuario_id != self.request.user.id:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Somente o autor pode editar este comentário.")
        mencionados = serializer.validated_data.pop("mencionados", [])
        comentario = serializer.save(
            editado_por=self.request.user,
            editado_em=timezone.now(),
        )
        reconciliar_notificacoes_mencoes(
            comentario=comentario,
            mencionados=mencionados,
            autor=self.request.user,
            plano=comentario.monitoramento.risco,
            tipo="monitoramento",
        )


class NotificacaoMencaoViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = NotificacaoMencao.objects.select_related(
        "usuario", "mencionado_por", "plano"
    )
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        return super().get_queryset().filter(usuario=self.request.user)

    def list(self, request, *args, **kwargs):
        notificacoes = self.get_queryset().filter(lida=False).select_related(
            "plano", "mencionado_por"
        )
        grupos = {}
        for notificacao in notificacoes:
            chave = (notificacao.plano_id, notificacao.mencionado_por_id)
            if chave not in grupos:
                grupos[chave] = {
                    "plano_uuid": str(notificacao.plano.uuid),
                    "plano_evento": notificacao.plano.evento,
                    "mencionado_por": notificacao.mencionado_por.nome,
                    "quantidade": 0,
                    "ids": [],
                }
            grupos[chave]["quantidade"] += 1
            grupos[chave]["ids"].append(notificacao.id)

        return Response({
            "quantidade": sum(grupo["quantidade"] for grupo in grupos.values()),
            "grupos": list(grupos.values()),
        })

    @action(detail=False, methods=["post"], url_path="marcar-lidas")
    def marcar_lidas(self, request):
        ids = request.data.get("ids")
        queryset = self.get_queryset().filter(lida=False)
        if isinstance(ids, list) and ids:
            queryset = queryset.filter(id__in=ids)
        queryset.update(lida=True)
        return Response({"mensagem": "Notificações marcadas como lidas."})
