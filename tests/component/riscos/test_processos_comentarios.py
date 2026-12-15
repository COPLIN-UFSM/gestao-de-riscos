import pytest
from rest_framework import status

from src.riscos.models import (
    ComentarioMonitoramento,
    ComentarioPlano,
    HistoricoPlano,
    Macroprocesso,
    Monitoramento,
    NotificacaoMencao,
    Processo,
)


@pytest.mark.django_db
class TestProcessoViewSet:
    def test_usuario_autenticado_cria_processo_compartilhado(
        self, api_client, usuario_gestor, setor_oficial, setor_secundario, macroprocesso_padrao
    ):
        api_client.force_authenticate(user=usuario_gestor)

        response = api_client.post(
            "/api/riscos/processos/",
            {
                "nome": "Processo compartilhado via API",
                "categoria": "Operacional",
                "macroprocesso": macroprocesso_padrao.id,
                "unidades": [setor_oficial.id, setor_secundario.id],
            },
            format="json",
        )

        assert response.status_code == status.HTTP_201_CREATED
        processo = Processo.objects.get(pk=response.data["id"])
        assert processo.macroprocesso == macroprocesso_padrao
        assert set(processo.unidades.values_list("id", flat=True)) == {
            setor_oficial.id,
            setor_secundario.id,
        }

    def test_filtra_processos_por_unidade(
        self, api_client, usuario_gestor, setor_oficial, setor_secundario, macroprocesso_padrao
    ):
        processo = Processo.objects.create(
            nome="Processo da unidade oficial",
            categoria="Operacional",
            macroprocesso=macroprocesso_padrao,
        )
        processo.unidades.add(setor_oficial)
        api_client.force_authenticate(user=usuario_gestor)

        response = api_client.get(f"/api/riscos/processos/?unidade={setor_secundario.id}")

        assert response.status_code == status.HTTP_200_OK
        assert response.data == []

    def test_unir_processos_migra_riscos_e_desativa_origem(
        self, api_client, usuario_gestor, risco_basico, setor_oficial, macroprocesso_padrao
    ):
        macro_destino = Macroprocesso.objects.create(nome="Macroprocesso de destino")
        origem = Processo.objects.create(
            nome="Processo de origem",
            categoria="Operacional",
            macroprocesso=macroprocesso_padrao,
        )
        destino = Processo.objects.create(
            nome="Processo de destino",
            categoria="Estratégico",
            macroprocesso=macro_destino,
        )
        origem.unidades.add(setor_oficial)
        risco_basico.processo = origem
        risco_basico.save()
        api_client.force_authenticate(user=usuario_gestor)

        response = api_client.post(
            f"/api/riscos/processos/{origem.id}/unir/",
            {"destino_id": destino.id},
            format="json",
        )

        assert response.status_code == status.HTTP_200_OK
        risco_basico.refresh_from_db()
        origem.refresh_from_db()
        assert risco_basico.processo == destino
        assert risco_basico.macroprocesso == macro_destino
        assert origem.ativo is False
        assert destino.unidades.filter(pk=setor_oficial.id).exists()
        assert response.data["riscos_migrados"] == 1
        assert HistoricoPlano.objects.filter(
            risco=risco_basico,
            descricao__contains="Processo migrado",
        ).exists()

    def test_unir_processos_requer_acesso_a_todas_as_unidades(
        self, api_client, usuario_gestor, setor_secundario, macroprocesso_padrao
    ):
        origem = Processo.objects.create(
            nome="Processo privado",
            categoria="Operacional",
            macroprocesso=macroprocesso_padrao,
        )
        destino = Processo.objects.create(
            nome="Processo público",
            categoria="Estratégico",
            macroprocesso=macroprocesso_padrao,
        )
        origem.unidades.add(setor_secundario)
        api_client.force_authenticate(user=usuario_gestor)

        response = api_client.post(
            f"/api/riscos/processos/{origem.id}/unir/",
            {"destino_id": destino.id},
            format="json",
        )

        assert response.status_code == status.HTTP_403_FORBIDDEN
        assert Processo.objects.filter(pk=origem.pk, ativo=True).exists()


@pytest.mark.django_db
class TestComentarioMonitoramentoViewSet:
    def test_usuario_do_setor_pode_comentar_e_autoria_e_forcada(
        self, api_client, risco_basico, usuario_gestor, usuario_outro_setor
    ):
        monitoramento = Monitoramento.objects.create(
            risco=risco_basico,
            resultados="Resultado",
            acoes_futuras="Ações",
            analise_critica="Análise",
        )
        api_client.force_authenticate(user=usuario_gestor)

        response = api_client.post(
            "/api/riscos/comentarios-monitoramento/",
            {
                "monitoramento": monitoramento.id,
                "usuario": usuario_outro_setor.id,
                "comentario": "Comentário do setor correto",
            },
            format="json",
        )

        assert response.status_code == status.HTTP_201_CREATED
        comentario = ComentarioMonitoramento.objects.get(pk=response.data["id"])
        assert comentario.usuario == usuario_gestor
        assert comentario.monitoramento == monitoramento

    def test_usuario_de_outro_setor_nao_pode_comentar(
        self, api_client, risco_basico, usuario_outro_setor
    ):
        monitoramento = Monitoramento.objects.create(
            risco=risco_basico,
            resultados="Resultado",
            acoes_futuras="Ações",
            analise_critica="Análise",
        )
        api_client.force_authenticate(user=usuario_outro_setor)

        response = api_client.post(
            "/api/riscos/comentarios-monitoramento/",
            {"monitoramento": monitoramento.id, "comentario": "Não autorizado"},
            format="json",
        )

        assert response.status_code == status.HTTP_403_FORBIDDEN


@pytest.mark.django_db
class TestComentarioPlanoViewSet:
    def test_usuario_do_setor_comenta_e_somente_autor_edita(
        self, api_client, risco_basico, usuario_gestor, usuario_outro_setor
    ):
        api_client.force_authenticate(user=usuario_gestor)
        criado = api_client.post(
            "/api/riscos/comentarios-plano/",
            {"plano": str(risco_basico.uuid), "comentario": "Comentário original"},
            format="json",
        )
        assert criado.status_code == status.HTTP_201_CREATED

        comentario_id = criado.data["id"]
        editado = api_client.patch(
            f"/api/riscos/comentarios-plano/{comentario_id}/",
            {"comentario": "Comentário corrigido"},
            format="json",
        )
        assert editado.status_code == status.HTTP_200_OK
        comentario = ComentarioPlano.objects.get(pk=comentario_id)
        assert comentario.comentario == "Comentário corrigido"
        assert comentario.editado_por == usuario_gestor
        assert comentario.editado_em is not None

        api_client.force_authenticate(user=usuario_outro_setor)
        tentativa = api_client.patch(
            f"/api/riscos/comentarios-plano/{comentario_id}/",
            {"comentario": "Tentativa indevida"},
            format="json",
        )
        assert tentativa.status_code == status.HTTP_404_NOT_FOUND

    def test_usuario_de_outro_setor_nao_pode_comentar_no_plano(
        self, api_client, risco_basico, usuario_outro_setor
    ):
        api_client.force_authenticate(user=usuario_outro_setor)

        response = api_client.post(
            "/api/riscos/comentarios-plano/",
            {"plano": str(risco_basico.uuid), "comentario": "Não autorizado"},
            format="json",
        )

        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_mencao_cria_notificacao_para_usuario_do_mesmo_setor(
        self, api_client, risco_basico, usuario_gestor, usuario_outro_setor
    ):
        usuario_gestor.setores.clear()
        usuario_gestor.setores.add(risco_basico.setor)
        usuario_outro_setor.setores.clear()
        usuario_outro_setor.setores.add(risco_basico.setor)
        api_client.force_authenticate(user=usuario_gestor)

        response = api_client.post(
            "/api/riscos/comentarios-plano/",
            {
                "plano": str(risco_basico.uuid),
                "comentario": f"@{usuario_outro_setor.nome}",
                "mencionados": [usuario_outro_setor.id],
            },
            format="json",
        )

        assert response.status_code == status.HTTP_201_CREATED
        notificacao = NotificacaoMencao.objects.get(usuario=usuario_outro_setor)
        assert notificacao.mencionado_por == usuario_gestor
        assert notificacao.plano == risco_basico

        api_client.force_authenticate(user=usuario_outro_setor)
        listagem = api_client.get("/api/riscos/notificacoes/")
        assert listagem.status_code == status.HTTP_200_OK
        assert listagem.data["quantidade"] == 1
        assert listagem.data["grupos"][0]["mencionado_por"] == usuario_gestor.nome

        comentario_id = notificacao.comentario_plano_id
        api_client.force_authenticate(user=usuario_gestor)
        editado = api_client.patch(
            f"/api/riscos/comentarios-plano/{comentario_id}/",
            {
                "comentario": "Menção removida",
                "mencionados": [],
            },
            format="json",
        )
        assert editado.status_code == status.HTTP_200_OK
        assert not NotificacaoMencao.objects.filter(
            usuario=usuario_outro_setor,
            comentario_plano_id=comentario_id,
        ).exists()
