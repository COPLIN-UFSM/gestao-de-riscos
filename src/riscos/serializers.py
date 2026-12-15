from django.utils import timezone
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from rest_framework.exceptions import ValidationError

from src.usuarios.models import Setor, Usuario
from src.usuarios.serializers import UnidadeOrganizacionalSerializer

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
    NotificacaoMencao,
)


class DesafioPDISerializer(serializers.ModelSerializer):
    class Meta:
        model = DesafioPDI
        fields = '__all__'

class MacroprocessoSerializer(serializers.ModelSerializer):
    class Meta:
        model = Macroprocesso
        fields = '__all__'


class ProcessoSerializer(serializers.ModelSerializer):
    macroprocesso_detalhes = MacroprocessoSerializer(source='macroprocesso', read_only=True)
    unidades = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=Setor.objects.all(),
        required=True,
        allow_empty=False,
    )

    class Meta:
        model = Processo
        fields = [
            'id', 'nome', 'categoria', 'macroprocesso', 'macroprocesso_detalhes',
            'unidades', 'ativo',
        ]
        read_only_fields = ['ativo']


class ProcessoDetalhesSerializer(serializers.ModelSerializer):
    class Meta:
        model = Processo
        fields = ['id', 'nome', 'categoria']


class ObjetivoPDISerializer(serializers.ModelSerializer):
    desafio_detalhes = DesafioPDISerializer(source='desafio', read_only=True)
    
    class Meta:
        model = ObjetivoPDI
        fields = ['id', 'codigo', 'descricao', 'desafio', 'desafio_detalhes']

class RiscoSerializer(serializers.ModelSerializer):
    setor = serializers.PrimaryKeyRelatedField(
        queryset=Setor.objects.all(),
        error_messages={
            'required': 'Selecione uma unidade ou departamento.',
            'null': 'Selecione uma unidade ou departamento.',
            'does_not_exist': 'Selecione uma unidade ou departamento válida.',
        },
    )
    objetivo = serializers.PrimaryKeyRelatedField(
        queryset=ObjetivoPDI.objects.all(),
        error_messages={
            'required': 'Selecione um desafio estratégico e um objetivo estratégico.',
            'null': 'Selecione um desafio estratégico e um objetivo estratégico.',
            'does_not_exist': 'Selecione um desafio estratégico e um objetivo estratégico válidos.',
        },
    )
    macroprocesso = serializers.PrimaryKeyRelatedField(
        queryset=Macroprocesso.objects.all(),
        error_messages={
            'required': 'Selecione um processo ou um macroprocesso.',
            'null': 'Selecione um processo ou um macroprocesso.',
            'does_not_exist': 'Selecione um processo ou macroprocesso válido.',
        },
        required=False,
    )
    processo = serializers.PrimaryKeyRelatedField(
        queryset=Processo.objects.all(),
        required=False,
        allow_null=True,
    )
    categoria = serializers.ChoiceField(
        choices=['Operacional', 'Estratégico', 'Integridade', 'Imagem', 'Financeiro'],
        error_messages={
            'required': 'Selecione uma categoria do risco.',
            'null': 'Selecione uma categoria do risco.',
            'invalid_choice': 'Selecione uma categoria do risco válida.',
        },
    )
    evento = serializers.CharField(error_messages={
        'required': 'Descreva o evento de risco.',
        'blank': 'Descreva o evento de risco.',
        'null': 'Descreva o evento de risco.',
    })
    causa = serializers.CharField(error_messages={
        'required': 'Descreva a causa do risco.',
        'blank': 'Descreva a causa do risco.',
        'null': 'Descreva a causa do risco.',
    })
    consequencia = serializers.CharField(error_messages={
        'required': 'Descreva a consequência do risco.',
        'blank': 'Descreva a consequência do risco.',
        'null': 'Descreva a consequência do risco.',
    })
    controles_atuais = serializers.CharField(error_messages={
        'required': 'Descreva os controles atuais.',
        'blank': 'Descreva os controles atuais.',
        'null': 'Descreva os controles atuais.',
    })
    eficacia_controle = serializers.ChoiceField(
        choices=['Inexistente', 'Fraco', 'Satisfatório', 'Forte'],
        error_messages={
            'required': 'Selecione a eficácia dos controles internos.',
            'null': 'Selecione a eficácia dos controles internos.',
            'invalid_choice': 'Selecione uma eficácia dos controles interna válida.',
        },
    )
    probabilidade = serializers.IntegerField(error_messages={
        'required': 'Informe a probabilidade do risco.',
        'null': 'Informe a probabilidade do risco.',
        'invalid': 'Informe a probabilidade do risco com um número válido.',
    })
    impacto = serializers.IntegerField(error_messages={
        'required': 'Informe o impacto do risco.',
        'null': 'Informe o impacto do risco.',
        'invalid': 'Informe o impacto do risco com um número válido.',
    })
    prob_residual = serializers.IntegerField(error_messages={
        'required': 'Informe a probabilidade residual.',
        'null': 'Informe a probabilidade residual.',
        'invalid': 'Informe a probabilidade residual com um número válido.',
    })
    imp_residual = serializers.IntegerField(error_messages={
        'required': 'Informe o impacto residual.',
        'null': 'Informe o impacto residual.',
        'invalid': 'Informe o impacto residual com um número válido.',
    })
    processo_detalhes = ProcessoDetalhesSerializer(source='processo', read_only=True)
    criado_em = serializers.DateTimeField(read_only=True)
    nivel_risco = serializers.IntegerField(read_only=True)
    nivel_residual = serializers.IntegerField(read_only=True)
    setor_detalhes = UnidadeOrganizacionalSerializer(source='setor', read_only=True)
    objetivo_detalhes = ObjetivoPDISerializer(source='objetivo', read_only=True)
    macroprocesso_detalhes = MacroprocessoSerializer(source='macroprocesso', read_only=True)
    periodo_acao = serializers.SerializerMethodField()
    possui_plano_acao = serializers.SerializerMethodField()
    possui_monitoramento = serializers.SerializerMethodField()
    favorito = serializers.SerializerMethodField()
    dias_sem_avanco_tratamento = serializers.SerializerMethodField()

    class Meta:
        model = Risco
        fields = [
            'uuid', 'criado_em', 'setor', 'setor_detalhes', 'objetivo', 'objetivo_detalhes',
            'macroprocesso', 'macroprocesso_detalhes', 'processo', 'processo_detalhes',
            'categoria', 'evento',
            'causa', 'consequencia', 'controles_atuais', 'eficacia_controle',
            'probabilidade', 'impacto', 'nivel_risco', 'prob_residual',
            'imp_residual', 'nivel_residual',
            'periodo_acao', 'possui_plano_acao', 'possui_monitoramento', 'favorito',
            'dias_sem_avanco_tratamento',
        ]

    @extend_schema_field(
        {
            "type": "object",
            "properties": {
                "data_inicio": {"type": "string", "format": "date", "nullable": True},
                "data_fim": {"type": "string", "format": "date", "nullable": True},
            },
            "required": ["data_inicio", "data_fim"],
        }
    )
    def get_periodo_acao(self, obj):
        acao = next(iter(obj.planos_acao.all()), None)
        if not acao:
            return {"data_inicio": None, "data_fim": None}
        return {
            "data_inicio": acao.data_inicio.isoformat(),
            "data_fim": acao.data_fim.isoformat(),
        }

    @extend_schema_field(serializers.BooleanField)
    def get_possui_plano_acao(self, obj):
        return any(True for _ in obj.planos_acao.all())

    @extend_schema_field(serializers.BooleanField)
    def get_possui_monitoramento(self, obj):
        return any(True for _ in obj.monitoramentos.all())

    @extend_schema_field(serializers.BooleanField)
    def get_favorito(self, obj):
        return getattr(obj, '_favorito_usuario', False)

    @extend_schema_field(serializers.IntegerField(min_value=0))
    def get_dias_sem_avanco_tratamento(self, obj):
        avancos = [
            monitoramento.data_verificacao
            for monitoramento in obj.monitoramentos.all()
            if monitoramento.avancou_tratamento and monitoramento.data_verificacao
        ]
        data_referencia = max(avancos) if avancos else (
            timezone.localtime(obj.criado_em).date() if obj.criado_em else timezone.localdate()
        )
        return max((timezone.localdate() - data_referencia).days, 0)

    def validate(self, data):
        processo = data.get('processo', getattr(self.instance, 'processo', None))
        macroprocesso = data.get('macroprocesso')
        if processo is not None:
            data['macroprocesso'] = processo.macroprocesso
            setor = data.get('setor', getattr(self.instance, 'setor', None))
            if setor is not None and not processo.unidades.filter(pk=setor.pk).exists():
                raise ValidationError({
                    'processo': "O processo selecionado não está associado à unidade do risco."
                })
        elif macroprocesso is None and (
            self.instance is None or 'processo' in data
        ):
            raise ValidationError({
                'macroprocesso': "Informe um macroprocesso quando nenhum processo for selecionado."
            })

        campos_escala = ['probabilidade', 'impacto', 'prob_residual', 'imp_residual']
        erros = {}
        for campo in campos_escala:
            valor = data.get(campo)
            if valor is not None and not 1 <= valor <= 5:
                erros[campo] = "O valor deve estar entre 1 e 5."
        if erros:
            raise ValidationError(erros)
        return data

class PlanoAcaoSerializer(serializers.ModelSerializer):
    criado_por_nome = serializers.CharField(source='criado_por.nome', read_only=True, allow_null=True)
    atualizado_por_nome = serializers.CharField(source='atualizado_por.nome', read_only=True, allow_null=True)
    risco = serializers.SlugRelatedField(
        slug_field='uuid',
        queryset=Risco.objects.all(),
        error_messages={
            'required': 'Selecione o risco ao qual o plano de ação pertence.',
            'null': 'Selecione o risco ao qual o plano de ação pertence.',
            'does_not_exist': 'Selecione um risco válido.',
        },
    )
    tipo_resposta = serializers.ChoiceField(
        choices=['Mitigar', 'Evitar', 'Transferir', 'Aceitar'],
        error_messages={
            'required': 'Selecione o tipo de resposta.',
            'null': 'Selecione o tipo de resposta.',
            'invalid_choice': 'Selecione um tipo de resposta válido.',
        },
    )
    descricao_acao = serializers.CharField(error_messages={
        'required': 'Descreva a ação de tratamento.',
        'blank': 'Descreva a ação de tratamento.',
        'null': 'Descreva a ação de tratamento.',
    })
    responsavel = serializers.CharField(error_messages={
        'required': 'Informe o responsável pela ação.',
        'blank': 'Informe o responsável pela ação.',
        'null': 'Informe o responsável pela ação.',
    })
    data_inicio = serializers.DateField(error_messages={
        'required': 'Informe a data de início.',
        'null': 'Informe a data de início.',
        'invalid': 'Informe uma data de início válida.',
    })
    data_fim = serializers.DateField(error_messages={
        'required': 'Informe a data prevista de término.',
        'null': 'Informe a data prevista de término.',
        'invalid': 'Informe uma data prevista de término válida.',
    })
    status = serializers.ChoiceField(
        choices=['Não iniciada', 'Em andamento', 'Concluída', 'Atrasada'],
        error_messages={
            'required': 'Selecione o status da ação.',
            'null': 'Selecione o status da ação.',
            'invalid_choice': 'Selecione um status da ação válido.',
        },
    )

    class Meta:
        model = PlanoAcao
        fields = '__all__'
        read_only_fields = [
            'criado_por', 'criado_em', 'criado_por_nome',
            'atualizado_por', 'atualizado_em', 'atualizado_por_nome',
        ]

class MonitoramentoSerializer(serializers.ModelSerializer):
    criado_por_nome = serializers.CharField(source='criado_por.nome', read_only=True, allow_null=True)
    atualizado_por_nome = serializers.CharField(source='atualizado_por.nome', read_only=True, allow_null=True)
    risco = serializers.SlugRelatedField(slug_field='uuid', queryset=Risco.objects.all())

    class Meta:
        model = Monitoramento
        fields = '__all__'
        read_only_fields = [
            'criado_por', 'criado_em', 'criado_por_nome',
            'atualizado_por', 'atualizado_em', 'atualizado_por_nome',
        ]


class ComentarioMonitoramentoSerializer(serializers.ModelSerializer):
    usuario_nome = serializers.CharField(source='usuario.nome', read_only=True)
    editado_por_nome = serializers.CharField(source='editado_por.nome', read_only=True, allow_null=True)
    mencionados = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=Usuario.objects.all(),
        write_only=True,
        required=False,
    )

    class Meta:
        model = ComentarioMonitoramento
        fields = [
            'id', 'monitoramento', 'usuario', 'usuario_nome', 'comentario', 'data_hora',
            'editado_por', 'editado_por_nome', 'editado_em',
            'mencionados',
        ]
        read_only_fields = [
            'id', 'usuario', 'usuario_nome', 'data_hora',
            'editado_por', 'editado_por_nome', 'editado_em',
        ]


class ComentarioPlanoSerializer(serializers.ModelSerializer):
    usuario_nome = serializers.CharField(source='usuario.nome', read_only=True)
    editado_por_nome = serializers.CharField(source='editado_por.nome', read_only=True, allow_null=True)
    plano = serializers.SlugRelatedField(
        slug_field='uuid',
        queryset=Risco.objects.all(),
    )
    mencionados = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=Usuario.objects.all(),
        write_only=True,
        required=False,
    )

    class Meta:
        model = ComentarioPlano
        fields = [
            'id', 'plano', 'usuario', 'usuario_nome', 'comentario', 'data_hora',
            'editado_por', 'editado_por_nome', 'editado_em',
            'mencionados',
        ]
        read_only_fields = [
            'id', 'usuario', 'usuario_nome', 'data_hora',
            'editado_por', 'editado_por_nome', 'editado_em',
        ]


class HistoricoPlanoSerializer(serializers.ModelSerializer):
    class Meta:
        model = HistoricoPlano
        fields = [
            'id', 'usuario', 'usuario_nome', 'data_hora', 'descricao',
            'plano_acao', 'monitoramento',
        ]
        read_only_fields = [
            'id', 'usuario', 'usuario_nome', 'data_hora', 'descricao',
            'plano_acao', 'monitoramento',
        ]
