package com.raxim.myscoutee.domain.showcase;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import java.util.List;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.mapping.MappingException;
import org.springframework.util.LinkedMultiValueMap;
import com.raxim.myscoutee.domain.showcase.document.SampleCard;
import com.raxim.myscoutee.domain.showcase.dto.SampleCardDtos;
import org.springframework.web.server.ResponseStatusException;
import com.raxim.myscoutee.domain.accounts.api.SelectedProfile;
import com.raxim.myscoutee.domain.showcase.controller.SampleCardController;
import com.raxim.myscoutee.domain.showcase.repository.SampleCardRepository;
import com.raxim.myscoutee.domain.showcase.service.SampleCardService;

@Tag("standard")
class SampleCardTest {
    @Test void invalidPagesNeverReachMongo() {
        var repository = mock(SampleCardRepository.class);
        var service = new SampleCardService(repository);
        for (int[] page : new int[][] {{-1,12},{1001,12},{0,0},{0,51}}) {
            assertThatThrownBy(() -> service.query(page[0],page[1]))
                    .isInstanceOf(ResponseStatusException.class).hasMessageContaining("400");
        }
        verifyNoInteractions(repository);
    }
    @Test void anonymousRequestNeverReadsCards() {
        var profiles = mock(SelectedProfile.class);
        var service = mock(SampleCardService.class);
        var controller = new SampleCardController(profiles,service);
        assertThatThrownBy(() -> controller.query(new LinkedMultiValueMap<>()))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("401");
        verifyNoInteractions(service);
    }
    @Test void selectedMemberCanReadTheRequestedPage() {
        var profiles = mock(SelectedProfile.class);
        var service = mock(SampleCardService.class);
        when(profiles.resolveSelectedUserId(null)).thenReturn("member");
        var controller = new SampleCardController(profiles,service);
        var params = new LinkedMultiValueMap<String, String>();
        params.add("page", " 1 ");
        params.add("page", "4");
        params.add("pageSize", "2");
        controller.query(params);
        verify(service).query(1,2);
        params.clear();
        params.add("page", " ");
        controller.query(params);
        verify(service).query(0,12);
        for (String invalid : List.of("4294967297", "1.5")) {
            params.set("pageSize", invalid);
            assertThatThrownBy(() -> controller.query(params))
                    .isInstanceOf(ResponseStatusException.class).hasMessageContaining("400");
        }
        verifyNoMoreInteractions(service);
    }

    @Test void readsOnlyTheRequestedPage() {
        var repository = mock(SampleCardRepository.class);
        var service = new SampleCardService(repository);
        var page = PageRequest.of(1, 2, Sort.by("id"));
        var row = new SampleCard("a", " Third ", null, null, null, null, null);
        when(repository.findAll(page)).thenReturn(new PageImpl<>(List.of(row), page, 3));
        var result = service.query(1, 2);
        assertThat(result.total()).isEqualTo(3);
        assertThat(result.items()).containsExactly(new SampleCardDtos.Card("a", " Third ", null, null, null, null, null));
        var empty = PageRequest.of(1000, 50, Sort.by("id"));
        when(repository.findAll(empty)).thenReturn(new PageImpl<>(List.of(), empty, 7));
        assertThat(service.query(1000, 50)).isEqualTo(new SampleCardDtos.Page(List.of(), 7));
        verify(repository).findAll(page);
        verify(repository).findAll(empty);
        verifyNoMoreInteractions(repository);
    }

    @Test void readFailuresReturnNoPartialResults() {
        var repository = mock(SampleCardRepository.class);
        var service = new SampleCardService(repository);
        var page = PageRequest.of(0, 1, Sort.by("id"));
        when(repository.findAll(page)).thenThrow(new DataAccessResourceFailureException("find"),
                new MappingException("invalid document"));
        for (int attempt = 0; attempt < 2; attempt++) {
            assertThatThrownBy(() -> service.query(0, 1))
                    .isInstanceOf(ResponseStatusException.class).hasMessageContaining("503");
        }
    }
}
