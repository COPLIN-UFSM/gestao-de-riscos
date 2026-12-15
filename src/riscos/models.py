import uuid as uuid_lib

from django.conf import settings
from django.db import models
from django.utils import timezone

# Importa pelo nome técnico "Setor" (nome da tabela DB e das migrations).
# O alias público é "UnidadeOrganizacional" — veja src/usuarios/models.py.
from src.usuarios.models import Setor


class SoftDeleteManager(models.Manager):
    """Retorna apenas registros ativos (ativo=True) por padrão."""
    def get_queryset(self):
        return super().get_queryset().filter(ativo=True)


class SoftDeleteModel(models.Model):
    """
    Mixin abstrato de soft delete.
    Registros nunca são removidos fisicamente — apenas marcados como ativo=False.
    Use `Model.all_objects` para acessar inclusive os desativados.
    """
    ativo = models.BooleanField(default=True, db_column="ativo")

    objects = SoftDeleteManager()
    all_objects = models.Manager()

    def delete(self, *args, **kwargs):
        self.ativo = False
        self.save(update_fields=['ativo'])

    class Meta:
        abstract = True


class DesafioPDI(SoftDeleteModel):
    numero = models.IntegerField(unique=True, verbose_name="Número do Desafio", db_column="numero")
    descricao = models.CharField(max_length=255, verbose_name="Descrição", db_column="descricao")

    class Meta:
        db_table = "desafios_pdi"
        verbose_name = "Desafio PDI"
        verbose_name_plural = "Desafios PDI"
        ordering = ["numero"]

    def __str__(self):
        return f"{self.numero} - {self.descricao}"


class Macroprocesso(SoftDeleteModel):
    nome = models.CharField(max_length=255, unique=True, verbose_name="Nome do Processo", db_column="nome")

    class Meta:
        db_table = "macroprocessos"
        verbose_name = "Macroprocesso"
        verbose_name_plural = "Macroprocessos"
        ordering = ["nome"]

    def __str__(self):
        return self.nome


class Processo(SoftDeleteModel):
    CATEGORIAS_CHOICES = [
        ('Operacional', 'Operacional'),
        ('Estratégico', 'Estratégico'),
        ('Integridade', 'Integridade'),
        ('Imagem', 'Imagem'),
        ('Financeiro', 'Financeiro'),
    ]

    nome = models.CharField(max_length=255, unique=True, db_column="nome")
    categoria = models.CharField(max_length=50, choices=CATEGORIAS_CHOICES, db_column="categoria")
    macroprocesso = models.ForeignKey(
        Macroprocesso,
        on_delete=models.PROTECT,
        related_name="processos",
        db_column="id_macroprocesso",
    )
    unidades = models.ManyToManyField(
        Setor,
        related_name="processos",
        db_table="riscos_processos",
        blank=True,
    )

    class Meta:
        db_table = "processos"
        verbose_name = "Processo"
        verbose_name_plural = "Processos"
        ordering = ["nome"]

    def __str__(self):
        return self.nome


class ObjetivoPDI(SoftDeleteModel):
    codigo = models.CharField(max_length=20, unique=True, verbose_name="Código", db_column="codigo")
    descricao = models.TextField(verbose_name="Descrição", db_column="descricao")
    desafio = models.ForeignKey(DesafioPDI, on_delete=models.CASCADE, related_name="objetivos", db_column="id_desafio")

    class Meta:
        db_table = "objetivos_pdi"
        verbose_name = "Objetivo PDI"
        verbose_name_plural = "Objetivos PDI"
        ordering = ["codigo"]

    def __str__(self):
        return f"{self.codigo} - {self.descricao[:50]}"


class Risco(SoftDeleteModel):
    uuid = models.UUIDField(default=uuid_lib.uuid4, unique=True, editable=False, db_column='uuid')
    criado_em = models.DateTimeField(auto_now_add=True, db_column='criado_em')

    CATEGORIAS_CHOICES = [
        ('Operacional', 'Operacional'),
        ('Estratégico', 'Estratégico'),
        ('Integridade', 'Integridade'),
        ('Imagem', 'Imagem'),
        ('Financeiro', 'Financeiro'),
    ]

    EFICACIA_CHOICES = [
        ('Inexistente', 'Inexistente'),
        ('Fraco', 'Fraco'),
        ('Satisfatório', 'Satisfatório'),
        ('Forte', 'Forte'),
    ]

    setor = models.ForeignKey(Setor, on_delete=models.CASCADE, related_name="riscos", db_column="id_setor")
    objetivo = models.ForeignKey(ObjetivoPDI, on_delete=models.CASCADE, related_name="riscos", db_column="id_objetivo")
    macroprocesso = models.ForeignKey(Macroprocesso, on_delete=models.CASCADE, related_name="riscos", db_column="id_macroprocesso")
    processo = models.ForeignKey(
        Processo,
        on_delete=models.SET_NULL,
        related_name="riscos",
        db_column="id_processo",
        null=True,
        blank=True,
    )
    
    categoria = models.CharField(max_length=50, choices=CATEGORIAS_CHOICES, db_column="categoria")
    evento = models.TextField(db_column="evento")
    causa = models.TextField(db_column="causa")
    consequencia = models.TextField(db_column="consequencia")
    
    controles_atuais = models.TextField(db_column="controles_atuais")
    eficacia_controle = models.CharField(max_length=50, choices=EFICACIA_CHOICES, db_column="eficacia_controle")
    
    probabilidade = models.IntegerField(db_column="probabilidade") # 1-5
    impacto = models.IntegerField(db_column="impacto") # 1-5
    nivel_risco = models.IntegerField(db_column="nivel_risco", editable=False)
    
    prob_residual = models.IntegerField(db_column="prob_residual") # 1-5
    imp_residual = models.IntegerField(db_column="imp_residual") # 1-5
    nivel_residual = models.IntegerField(db_column="nivel_residual", editable=False)

    class Meta:
        db_table = "riscos"
        verbose_name = "Risco"
        verbose_name_plural = "Riscos"

    def save(self, *args, **kwargs):
        if self.processo_id:
            self.macroprocesso_id = self.processo.macroprocesso_id
        self.nivel_risco = self.probabilidade * self.impacto
        self.nivel_residual = self.prob_residual * self.imp_residual
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        # Cascata: desativa planos de ação e monitoramentos vinculados
        PlanoAcao.all_objects.filter(risco=self).update(ativo=False)
        Monitoramento.all_objects.filter(risco=self).update(ativo=False)
        self.ativo = False
        self.save(update_fields=['ativo'])

    def __str__(self):
        return f"Risco {self.id} - {self.setor.label_curto}"


class RiscoFavorito(models.Model):
    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="riscos_favoritos",
    )
    risco = models.ForeignKey(
        Risco,
        on_delete=models.CASCADE,
        related_name="favoritado_por",
    )

    class Meta:
        db_table = "riscos_favoritos"
        constraints = [
            models.UniqueConstraint(
                fields=["usuario", "risco"],
                name="uniq_risco_favorito_usuario",
            )
        ]


class PlanoAcao(SoftDeleteModel):
    RESPOSTA_CHOICES = [
        ('Mitigar', 'Mitigar'),
        ('Evitar', 'Evitar'),
        ('Transferir', 'Transferir'),
        ('Aceitar', 'Aceitar'),
    ]

    STATUS_CHOICES = [
        ('Não iniciada', 'Não iniciada'),
        ('Em andamento', 'Em andamento'),
        ('Concluída', 'Concluída'),
        ('Atrasada', 'Atrasada'),
    ]

    risco = models.ForeignKey(Risco, on_delete=models.CASCADE, related_name="planos_acao", db_column="id_risco")
    criado_por = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="planos_acao_criados",
        db_column="id_criado_por",
        null=True,
        blank=True,
    )
    criado_em = models.DateTimeField(
        default=timezone.now,
        null=True,
        blank=True,
        db_column="criado_em",
    )
    atualizado_por = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="planos_acao_atualizados",
        db_column="id_atualizado_por",
        null=True,
        blank=True,
    )
    atualizado_em = models.DateTimeField(null=True, blank=True, db_column="atualizado_em")
    tipo_resposta = models.CharField(max_length=50, choices=RESPOSTA_CHOICES, db_column="tipo_resposta")
    descricao_acao = models.TextField(db_column="descricao_acao")
    responsavel = models.CharField(max_length=255, db_column="responsavel")
    parceiros = models.TextField(db_column="parceiros", null=True, blank=True)
    data_inicio = models.DateField(db_column="data_inicio")
    data_fim = models.DateField(db_column="data_fim")
    status = models.CharField(max_length=50, choices=STATUS_CHOICES, db_column="status")
    progresso = models.IntegerField(default=0, db_column="progresso")
    observacoes = models.TextField(db_column="observacoes", null=True, blank=True)

    class Meta:
        db_table = "planos_acao"
        verbose_name = "Plano de Ação"
        verbose_name_plural = "Planos de Ação"


class HistoricoPlano(models.Model):
    risco = models.ForeignKey(Risco, on_delete=models.CASCADE, related_name="historico", db_column="id_risco")
    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="historicos_risco",
        db_column="id_usuario",
        null=True,
        blank=True,
    )
    plano_acao = models.ForeignKey(
        PlanoAcao,
        on_delete=models.SET_NULL,
        related_name="historico",
        db_column="id_plano_acao",
        null=True,
        blank=True,
    )
    monitoramento = models.ForeignKey(
        "Monitoramento",
        on_delete=models.SET_NULL,
        related_name="historico",
        db_column="id_monitoramento",
        null=True,
        blank=True,
    )
    usuario_nome = models.CharField(max_length=255, db_column="usuario_nome")
    data_hora = models.DateTimeField(auto_now_add=True, db_column="data_hora")
    descricao = models.CharField(max_length=255, db_column="descricao")

    class Meta:
        db_table = "historico_planos"
        verbose_name = "Histórico do Plano"
        verbose_name_plural = "Históricos dos Planos"
        ordering = ["-data_hora", "-id"]


class Monitoramento(SoftDeleteModel):
    risco = models.ForeignKey(Risco, on_delete=models.CASCADE, related_name="monitoramentos", db_column="id_risco")
    criado_por = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="monitoramentos_criados",
        db_column="id_criado_por",
        null=True,
        blank=True,
    )
    criado_em = models.DateTimeField(
        default=timezone.now,
        null=True,
        blank=True,
        db_column="criado_em",
    )
    atualizado_por = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="monitoramentos_atualizados",
        db_column="id_atualizado_por",
        null=True,
        blank=True,
    )
    atualizado_em = models.DateTimeField(null=True, blank=True, db_column="atualizado_em")
    data_verificacao = models.DateField(auto_now_add=True, db_column="data_verificacao")
    resultados = models.TextField(db_column="resultados")
    acoes_futuras = models.TextField(db_column="acoes_futuras")
    analise_critica = models.TextField(db_column="analise_critica")
    avancou_tratamento = models.BooleanField(default=False, db_column="avancou_tratamento")

    class Meta:
        db_table = "monitoramentos"
        verbose_name = "Monitoramento"
        verbose_name_plural = "Monitoramentos"


class ComentarioMonitoramento(models.Model):
    monitoramento = models.ForeignKey(
        Monitoramento,
        on_delete=models.CASCADE,
        related_name="comentarios",
        db_column="id_monitoramento",
    )
    usuario = models.ForeignKey(
        "usuarios.Usuario",
        on_delete=models.PROTECT,
        related_name="comentarios_monitoramento",
        db_column="id_usuario",
    )
    editado_por = models.ForeignKey(
        "usuarios.Usuario",
        on_delete=models.PROTECT,
        related_name="edicoes_comentarios_monitoramento",
        db_column="id_editado_por",
        null=True,
        blank=True,
    )
    editado_em = models.DateTimeField(null=True, blank=True, db_column="editado_em")
    comentario = models.TextField(db_column="comentario")
    data_hora = models.DateTimeField(auto_now_add=True, db_column="data_hora")

    class Meta:
        db_table = "comentarios_monitoramento"
        verbose_name = "Comentário de Monitoramento"
        verbose_name_plural = "Comentários de Monitoramento"
        ordering = ["data_hora", "id"]


class ComentarioPlano(models.Model):
    plano = models.ForeignKey(
        Risco,
        on_delete=models.CASCADE,
        related_name="comentarios",
        db_column="id_plano",
    )
    usuario = models.ForeignKey(
        "usuarios.Usuario",
        on_delete=models.PROTECT,
        related_name="comentarios_plano",
        db_column="id_usuario",
    )
    comentario = models.TextField(db_column="comentario")
    data_hora = models.DateTimeField(auto_now_add=True, db_column="data_hora")
    editado_por = models.ForeignKey(
        "usuarios.Usuario",
        on_delete=models.PROTECT,
        related_name="edicoes_comentarios_plano",
        db_column="id_editado_por",
        null=True,
        blank=True,
    )
    editado_em = models.DateTimeField(null=True, blank=True, db_column="editado_em")

    class Meta:
        db_table = "comentarios_plano"
        verbose_name = "Comentário do Plano"
        verbose_name_plural = "Comentários do Plano"
        ordering = ["data_hora", "id"]


class NotificacaoMencao(models.Model):
    usuario = models.ForeignKey(
        "usuarios.Usuario",
        on_delete=models.CASCADE,
        related_name="notificacoes_mencoes",
        db_column="id_usuario",
    )
    mencionado_por = models.ForeignKey(
        "usuarios.Usuario",
        on_delete=models.CASCADE,
        related_name="mencoes_realizadas",
        db_column="id_mencionado_por",
    )
    plano = models.ForeignKey(
        Risco,
        on_delete=models.CASCADE,
        related_name="notificacoes_mencoes",
        db_column="id_plano",
    )
    comentario_plano = models.ForeignKey(
        ComentarioPlano,
        on_delete=models.CASCADE,
        related_name="notificacoes",
        db_column="id_comentario_plano",
        null=True,
        blank=True,
    )
    comentario_monitoramento = models.ForeignKey(
        ComentarioMonitoramento,
        on_delete=models.CASCADE,
        related_name="notificacoes",
        db_column="id_comentario_monitoramento",
        null=True,
        blank=True,
    )
    lida = models.BooleanField(default=False, db_column="lida")
    criada_em = models.DateTimeField(auto_now_add=True, db_column="criada_em")

    class Meta:
        db_table = "notificacoes_mencoes"
        verbose_name = "Notificação de menção"
        verbose_name_plural = "Notificações de menções"
        ordering = ["-criada_em", "-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["usuario", "comentario_plano"],
                name="uniq_mencao_comentario_plano",
                condition=models.Q(comentario_plano__isnull=False),
            ),
            models.UniqueConstraint(
                fields=["usuario", "comentario_monitoramento"],
                name="uniq_mencao_comentario_monitor",
                condition=models.Q(comentario_monitoramento__isnull=False),
            ),
        ]
